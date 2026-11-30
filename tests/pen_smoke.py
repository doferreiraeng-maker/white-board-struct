"""Pressão e eventos de digitalizador simulados no Chromium."""
from json import loads
from zipfile import ZipFile

from playwright.sync_api import expect

from png_smoke import open_export
from scenes_smoke import button, open_file


def new_board(context, url):
    page = context.new_page()
    page.set_default_timeout(6500)
    page.goto(url)
    button(page, "Abrir biblioteca").click()
    button(page, "Novo quadro").click()
    canvas = page.get_by_test_id("canvas")
    expect(canvas).to_be_visible()
    button(page, "Cor Azul").click()
    page.get_by_label("Espessura do traço").select_option("12")
    return page, canvas


def check_pressure_ink(browser, url, output, capture=False):
    with browser.new_context(viewport={"width": 1280, "height": 860}, accept_downloads=True) as context:
        page, canvas = new_board(context, url)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        cdp = context.new_cdp_session(page)

        def pen(kind, x, y, force):
            cdp.send("Input.dispatchMouseEvent", dict(type=kind, x=x, y=y, pointerType="pen",
                     force=force, button="none" if kind == "mouseMoved" else "left",
                     buttons=0 if kind == "mouseReleased" else 1,
                     clickCount=int(kind != "mouseMoved")))

        def draw_line(y, samples):
            first_x, first_force = samples[0]
            pen("mousePressed", first_x, y, first_force)
            for x, force in samples[1:]:
                pen("mouseMoved", x, y, force)
            pen("mouseReleased", samples[-1][0], y, 0)

        draw_line(272, [(230, .12), (290, .18), (360, .25), (430, .42),
                        (500, .62), (575, .85), (650, .95), (740, .95)])
        page.mouse.move(230, 340)
        page.mouse.down()
        page.mouse.move(740, 340, steps=6)
        page.mouse.up()
        draw_line(407, [(230, .5), (345, .5), (510, .5), (740, .5)])

        ink = canvas.locator('[data-kind="ink"]')
        outline = ink.locator("[data-pressure-outline]")
        expect(ink).to_have_count(3)
        expect(outline).to_have_count(1)
        expect(outline).to_have_attribute("fill", "#2882b8")
        expect(ink.nth(1).locator("path").last).to_have_attribute("stroke-width", "12")
        expect(ink.nth(2).locator("path").last).to_have_attribute("stroke-width", "12")
        shape = outline.get_attribute("d")
        if capture:
            page.screenshot(path=output / "pressao-editor.png", clip={"x": 185, "y": 235, "width": 610, "height": 218})

        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        with page.expect_download() as saved:
            button(page, "Exportar").click()
            button(page, "Exportar .wbs").click()
        path = output / "variacao-de-pressao.wbs"
        saved.value.save_as(path)
        with ZipFile(path) as archive:
            manifest = loads(archive.read("board.json"))
            assert manifest["version"] == 5
            points = [item["points"] for item in manifest["board"]["items"]]
            assert points[0][0]["pressure"] == .12
            assert points[0][-1]["pressure"] == .95
            assert all("pressure" not in point for stroke in points[1:] for point in stroke)
            assert loads(archive.read("card.json"))["preview"].startswith("data:image/")

        button(page, "Selecionar").click()
        page.mouse.click(490, 272)
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)
        dialog = open_export(page)
        dialog.get_by_label("Alcance").select_option("selection")
        dialog.get_by_label("Margem").select_option("0")
        dialog.get_by_label("Fundo").select_option("transparent")
        with page.expect_download() as png:
            button(dialog, "Salvar PNG").click()
        bitmap = output / "pressao.png"
        png.value.save_as(bitmap)
        receiver = context.new_page()
        receiver.goto(url)
        receiver.set_content('<input type="file">')
        receiver.locator("input").set_input_files(str(bitmap))
        pixels = receiver.locator("input").evaluate("""async input => {
          const image = await createImageBitmap(input.files[0]);
          const canvas = document.createElement('canvas');
          const { width: w, height: h } = image;
          canvas.width = w; canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0);
          const at = x => [...ctx.getImageData(Math.round(x * w), 0, 1, h).data]
            .filter((v, index) => index % 4 === 3 && v >= 200).length;
          return { w, h, light: at(.15), hard: at(.85) };
        }""")
        assert 500 < pixels["w"] < 540 and 16 <= pixels["h"] <= 22, pixels
        assert 2 <= pixels["light"] <= 9 and pixels["hard"] >= pixels["light"] + 7, pixels
        receiver.close()
        assert not errors, errors

    with browser.new_context(viewport={"width": 1280, "height": 860}) as fresh:
        reopened = fresh.new_page()
        open_file(reopened, url, str(path))
        expect(reopened.locator('[data-kind="ink"]')).to_have_count(3)
        expect(reopened.locator("[data-pressure-outline]")).to_have_attribute("d", shape)


def check_palm_and_eraser(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 860}, has_touch=True) as context:
        # Synthetic IDs supplement Chromium's CDP events, which don't expose the eraser button.
        context.add_init_script("""(() => {
          window.penTestCaptures = [];
          const capture = Element.prototype.setPointerCapture;
          Element.prototype.setPointerCapture = function(id) {
            if (id >= 8200 && this.matches('.drawing')) { penTestCaptures.push(id); return; }
            return capture.call(this, id);
          };
          window.penTestInput = ({type, id, device, x, y, button, buttons, force, coalesced}) => {
            const board = document.querySelector('.drawing');
            const hit = document.elementFromPoint(x, y);
            const input = new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id,
              pointerType: device, isPrimary: true, clientX: x, clientY: y, button, buttons, pressure: force });
            if (coalesced) Object.defineProperty(input, 'getCoalescedEvents', {
              value: () => coalesced.map(([clientX, clientY, pressure]) => new PointerEvent('pointermove', {
                pointerId: id, pointerType: device, clientX, clientY, pressure, buttons,
              })),
            });
            (board.contains(hit) ? hit : board).dispatchEvent(input);
          };
        })()""")
        page, canvas = new_board(context, url)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        finger = page.get_by_role("checkbox", name="Desenhar com o dedo")
        expect(finger).to_be_checked()
        finger.uncheck()
        ink = canvas.locator('[data-kind="ink"]')
        world = canvas.locator(":scope > g")
        original = world.get_attribute("transform")

        def send(phase, id, x, y, *, device="pen", button=None, buttons=None, force=.5, coalesced=None):
            active = phase in ("down", "move")
            page.evaluate("payload => penTestInput(payload)", dict(type="pointer" + phase, id=id, device=device, x=x, y=y,
                          button=(0 if phase == "down" else -1) if button is None else button,
                          buttons=int(active) if buttons is None else buttons,
                          force=force if active else 0, coalesced=coalesced))

        # One finger already touches the screen. A second palm contact arrives mid-stroke.
        send("down", 8201, 650, 500, device="touch")
        send("down", 8202, 230, 260, force=.22)
        send("down", 8203, 790, 500, device="touch")
        send("move", 8201, 560, 550, device="touch")
        send("move", 8203, 900, 550, device="touch")
        send("move", 8202, 430, 260, force=.9, coalesced=[(321, 299, .46), (430, 260, .9)])
        page.wait_for_function("document.querySelector('[data-pressure-outline]')?.getBBox().height > 40")
        outline = ink.locator("[data-pressure-outline]")
        shape = outline.get_attribute("d")
        send("up", 8202, 430, 260)
        send("move", 8203, 950, 560, device="touch")
        expect(ink).to_have_count(1)
        expect(world).to_have_attribute("transform", original)
        assert page.evaluate("penTestCaptures") == [8201, 8202]
        expect(outline).to_have_attribute("d", shape)
        send("up", 8201, 560, 550, device="touch")
        send("up", 8203, 950, 560, device="touch")

        send("down", 8204, 230, 260, button=5, buttons=32)
        expect(ink).to_have_count(0)
        send("cancel", 8204, 230, 260)
        expect(ink).to_have_count(1)
        send("down", 8205, 230, 260, button=-1, buttons=32)
        send("up", 8205, 230, 260, button=5)
        expect(ink).to_have_count(0)
        expect(button(page, "Caneta")).to_have_attribute("aria-pressed", "true")
        expect(page.get_by_label("Espessura do traço")).to_have_value("12")
        page.keyboard.press("Control+z")
        expect(ink).to_have_count(1)

        send("down", 8206, 250, 400)
        send("move", 8206, 310, 420)
        send("up", 8206, 310, 420)
        expect(ink).to_have_count(2)
        expect(ink.last.locator("path").last).to_have_attribute("stroke", "#2882b8")
        expect(ink.last.locator("path").last).to_have_attribute("stroke-width", "12")
        send("down", 8207, 250, 550, force=.7)
        send("move", 8207, 310, 570, force=.9)
        expect(ink).to_have_count(3)
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        expect(ink).to_have_count(2)

        finger_cdp = context.new_cdp_session(page)
        for kind, points in [
            ("touchStart", [(540, 520), (740, 520)]),
            ("touchMove", [(490, 535), (800, 535)]),
            ("touchEnd", []),
        ]:
            finger_cdp.send("Input.dispatchTouchEvent", dict(type=kind, touchPoints=[
                dict(id=i+1, x=x, y=y) for i, (x, y) in enumerate(points)
            ]))
        expect(world).not_to_have_attribute("transform", original)
        expect(ink).to_have_count(2)
        assert not errors, errors

        new_page, _ = new_board(context, url)
        expect(new_page.get_by_role("checkbox", name="Desenhar com o dedo")).not_to_be_checked()
