"""Tinta temporária em cenas e em exploração livre, sem editar o quadro por acidente."""
from io import BytesIO
from json import loads
from zipfile import ZipFile

from playwright.sync_api import expect

from presentation_smoke import SCENES, expect_fit, presentation_file
from scenes_smoke import button, lesson_file, open_file


def at(world, x, y):
    return world.evaluate("""(g, [x, y]) => {
        const client = new DOMPoint(x, y).matrixTransform(g.getScreenCTM());
        return [client.x, client.y];
    }""", [x, y])


def drag(page, world, start, end):
    page.mouse.move(*at(world, *start))
    page.mouse.down()
    page.mouse.move(*at(world, *end), steps=8)
    page.mouse.up()


def export_board(page, path):
    button(page, "Exportar").click()
    dialog = page.get_by_role("dialog", name="Exportar quadro")
    with page.expect_download() as download:
        button(dialog, "Exportar .wbs").click()
    download.value.save_as(path)
    with ZipFile(path) as archive:
        return loads(archive.read("board.json"))


def check_scene_annotations(browser, url, output):
    file, original = presentation_file()
    with browser.new_context(viewport={"width": 1180, "height": 760}, accept_downloads=True,
                             reduced_motion="reduce") as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.reject(new Error('sem tela cheia'));")
        open_file(page, url, file)
        save = button(page, "Salvar")
        save.click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        canvas = page.get_by_test_id("canvas")
        world = canvas.locator(":scope > g")
        notes = canvas.locator("[data-presentation-annotation]")
        items = canvas.locator("[data-item]")
        bar = page.get_by_role("region", name="Apresentação por cenas")
        index = bar.get_by_label("Índice de cenas")
        leave = button(bar, "Sair da apresentação")
        dialog = page.get_by_role("dialog", name="Guardar anotações da apresentação?")
        editor_camera = world.get_attribute("transform")

        button(page, "Apresentar").click()
        expect_fit(page, SCENES[0]["rect"])
        expect(button(bar, "Desfazer anotação")).to_be_disabled()
        canvas.press("1")
        canvas.press("p")
        expect(button(bar, "Caneta da apresentação")).to_have_attribute("aria-pressed", "true")
        drag(page, world, (-947, -155), (-765, -155))
        expect(notes).to_have_count(1)
        first = notes.first.get_attribute("transform")
        expect(items).to_have_count(4)
        canvas.press("PageDown")
        expect(index).to_have_value("resolucao")
        expect_fit(page, SCENES[1]["rect"])
        drag(page, world, (-140, 112), (140, 112))
        expect(notes).to_have_count(2)

        canvas.press("e")
        # Erasing on the base shape neither changes it nor creates an undo step.
        page.mouse.click(*at(world, 0, 0))
        expect(items).to_have_count(4)
        expect(notes).to_have_count(2)
        canvas.press("Control+z")
        expect(notes).to_have_count(1)
        button(bar, "Caneta da apresentação").click()
        drag(page, world, (-140, 112), (140, 112))
        button(bar, "Borracha da apresentação").click()
        page.mouse.click(*at(world, 0, 112))
        expect(notes).to_have_count(1)
        canvas.press("Control+z")
        expect(notes).to_have_count(2)
        button(bar, "Limpar anotações da sessão").click()
        expect(notes).to_have_count(0)
        expect(items).to_have_count(4)
        button(bar, "Desfazer anotação").click()
        expect(notes).to_have_count(2)

        button(bar, "Cena anterior").click()
        expect_fit(page, SCENES[0]["rect"])
        anchor = at(world, -947, -155)
        canvas.press("h")
        drag(page, world, (-910, 85), (-825, 123))
        expect(bar.get_by_text("Exploração livre", exact=True)).to_be_visible()
        button(bar, "Diminuir zoom").click()
        assert at(world, -947, -155) != anchor
        expect(notes.first).to_have_attribute("transform", first)
        canvas.press("0")
        expect_fit(page, SCENES[0]["rect"])
        expect(notes.first).to_have_attribute("transform", first)

        canvas.press("l")
        page.mouse.move(*at(world, -850, -60))
        expect(page.locator("[data-laser-point]")).to_be_visible()
        expect(notes).to_have_count(2)
        canvas.press("p")
        expect(button(bar, "Apontador laser")).to_have_attribute("aria-pressed", "false")
        expect(page.locator(".presentation-laser-layer")).to_have_count(0)

        page.set_viewport_size({"width": 390, "height": 844})
        expect_fit(page, SCENES[0]["rect"])
        assert bar.evaluate("el => el.scrollWidth <= el.clientWidth")
        expect(notes.first).to_have_attribute("transform", first)
        canvas.press("Escape")
        expect(dialog.get_by_text("Há 2 traços nesta sessão.", exact=False)).to_be_visible()
        button(dialog, "Voltar à apresentação").click()
        expect(dialog).to_have_count(0)
        expect(canvas).to_be_focused()
        expect(index).to_have_value("enunciado")
        expect(notes).to_have_count(2)
        expect(button(bar, "Caneta da apresentação")).to_have_attribute("aria-pressed", "true")
        leave.click()
        expect(dialog).to_be_visible()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(notes).to_have_count(2)
        leave.click()
        button(dialog, "Descartar").click()
        expect(notes).to_have_count(0)
        expect(button(page, "Desfazer")).to_be_disabled()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        page.set_viewport_size({"width": 1180, "height": 760})
        expect(world).to_have_attribute("transform", editor_camera)
        button(page, "Apresentar").click()
        expect(button(bar, "Desfazer anotação")).to_be_disabled()
        leave.click()
        expect(dialog).to_have_count(0)
        exported = export_board(page, output / "sessao-descartada.wbs")
        assert exported["board"]["items"] == original["board"]["items"]
        assert exported["board"]["scenes"] == original["board"]["scenes"]
        assert exported["camera"] == original["camera"]
        assert not errors, errors


def check_incorporated_annotations(browser, url, output):
    source = lesson_file()
    with ZipFile(BytesIO(source["buffer"])) as archive:
        original = loads(archive.read("board.json"))
    path = output / "sessao-incorporada.wbs"
    with browser.new_context(viewport={"width": 1080, "height": 740}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        open_file(page, url, source)
        canvas = page.get_by_test_id("canvas")
        world = canvas.locator(":scope > g")
        notes = canvas.locator("[data-presentation-annotation]")
        ink = canvas.locator('[data-kind="ink"]')
        selected = canvas.locator('[data-selection-box="1"]')
        button(page, "Selecionar").click()
        canvas.locator('[data-item="a"]').click()
        expect(selected).to_have_count(1)
        editor_camera = world.get_attribute("transform")
        cdp = context.new_cdp_session(page)

        button(page, "Apresentar").click()
        native = page.evaluate("document.fullscreenEnabled")
        if native:
            page.wait_for_function("document.fullscreenElement === document.documentElement")
        button(page, "Aumentar zoom").click()
        canvas.press("2")
        canvas.press("p")
        for phase, dx, force in (("mousePressed", -950, .2), ("mouseMoved", -900, .4),
                                 ("mouseMoved", -840, .85), ("mouseReleased", -840, 0)):
            x, y = at(world, dx, 103)
            cdp.send("Input.dispatchMouseEvent", dict(type=phase, x=x, y=y, pointerType="pen", force=force,
                     button="none" if phase == "mouseMoved" else "left", buttons=int(phase != "mouseReleased"),
                     clickCount=int(phase != "mouseMoved")))
        expect(notes.first.locator("[data-pressure-outline]")).to_have_count(1)
        canvas.press("3")
        drag(page, world, (-920, -110), (-760, -110))
        drag(page, world, (-920, -158), (-760, -158))
        expect(notes).to_have_count(3)
        button(page, "Borracha da apresentação").click()
        page.mouse.click(*at(world, -835, -158))
        expect(notes).to_have_count(2)
        ids = notes.evaluate_all("nodes => nodes.map(n => n.getAttribute('data-presentation-annotation'))")
        appearance = notes.evaluate_all("""nodes => nodes.map(n => ({
            at: n.getAttribute('transform'), path: n.lastChild.getAttribute('d'),
            color: n.lastChild.getAttribute('fill') === 'none' ? n.lastChild.getAttribute('stroke') : n.lastChild.getAttribute('fill'),
        }))""")
        expect(ink).to_have_count(0)

        leave = button(page, "Sair da apresentação")
        dialog = page.get_by_role("dialog", name="Guardar anotações da apresentação?")
        if native:
            page.evaluate("document.exitFullscreen()")
        else:
            leave.click()
        expect(dialog).to_be_visible()
        button(dialog, "Voltar à apresentação").click()
        expect(notes).to_have_count(2)
        assert not page.evaluate("Boolean(document.fullscreenElement)")
        leave.click()
        button(dialog, "Incorporar ao quadro").click()
        expect(dialog).to_have_count(0)
        expect(world).to_have_attribute("transform", editor_camera)
        expect(selected).to_have_count(1)
        expect(notes).to_have_count(0)
        expect(ink).to_have_count(2)
        for id, style in zip(ids, appearance):
            object_ = canvas.locator(f'[data-item="{id}"]')
            expect(object_).to_have_attribute("transform", style["at"])
            expect(object_.locator("path[opacity]")).to_have_attribute("d", style["path"])
        canvas.press("Control+z")
        expect(ink).to_have_count(0)
        expect(canvas.locator("[data-item]")).to_have_count(4)
        expect(button(page, "Desfazer")).to_be_disabled()
        canvas.press("Control+Shift+z")
        expect(ink).to_have_count(2)
        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        exported = export_board(page, path)
        assert exported["version"] == 5
        assert exported["camera"] == original["camera"]
        items = exported["board"]["items"]
        assert items[:4] == original["board"]["items"]
        assert [i["id"] for i in items[4:]] == ids
        assert [i["color"] for i in items[4:]] == [style["color"] for style in appearance]
        for item, (x, y) in zip(items[4:], [(-950, 103), (-920, -110)]):
            assert abs(item["x"] - x) < 1 and abs(item["y"] - y) < 1, item
        assert items[4]["tip"] == "arrow" and any(p.get("pressure", 0) > .8 for p in items[4]["points"])
        assert items[5]["marker"] and items[5]["width"] == 28
        assert not errors, errors

    with browser.new_context(viewport={"width": 1080, "height": 740}) as context:
        page = context.new_page()
        open_file(page, url, str(path))
        expect(page.locator('[data-kind="ink"]')).to_have_count(2)
        expect(page.locator("[data-pressure-outline]")).to_have_attribute("d", appearance[0]["path"])
        button(page, "Borracha").click()
        world = page.get_by_test_id("canvas").locator(":scope > g")
        page.mouse.click(*at(world, -830, -110))
        expect(page.locator('[data-kind="ink"]')).to_have_count(1)
        expect(page.locator('[data-kind="shape"]')).to_have_count(4)
