"""O laser só aparece na projeção e não altera o arquivo, a miniatura ou o PNG."""
from io import BytesIO
from json import dumps, loads
from struct import pack
from zipfile import ZipFile
from zlib import compress, crc32

from playwright.sync_api import expect

from png_smoke import open_export
from presentation_smoke import expect_fit
from scenes_smoke import button, lesson_file, open_file


SCENES = [
    dict(id="formula", title="Fórmula e figura", rect=dict(x=-230, y=-140, w=460, h=280)),
    dict(id="exemplo", title="Exemplo", rect=dict(x=510, y=-95, w=240, h=190)),
]


def laser_file():
    items = [
        dict(id="formula", kind="text", x=-196, y=-60, size=39, text="a² + b² = c²", color="#253049"),
        dict(id="foto", kind="image", x=0, y=-110, w=210, h=220, asset="foto", alt="Figura escura"),
        dict(id="exemplo", kind="shape", shape="process", x=570, y=-34, w=120, h=68,
             label="Exemplo", color="#394ad0"),
    ]
    manifest = dict(format="WhiteboardStruct", version=3, camera=dict(x=0, y=0, zoom=1),
                    board=dict(id="laser-teste", title="Aula com laser", created="2026-01-01T00:00:00Z",
                               grid=False, items=items, scenes=SCENES, assets={"foto": "image/png"}))

    def chunk(tag, content):
        return pack(">I", len(content)) + tag + content + pack(">I", crc32(tag + content))

    # A dark, textured image keeps the background check independent of external assets.
    pixels = b"".join(bytes([0] + [value for x in range(16)
                                   for value in (15 + (x+y) % 12, 22 + y, 36 + x + y, 255)]) for y in range(16))
    texture = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", pack(">2I5B", 16, 16, 8, 6, 0, 0, 0))
               + chunk(b"IDAT", compress(pixels)) + chunk(b"IEND", b""))
    archive = BytesIO()
    with ZipFile(archive, "w") as file:
        file.writestr("board.json", dumps(manifest))
        file.writestr("assets/foto.png", texture)
    return dict(name="laser.wbs", mimeType="application/zip", buffer=archive.getvalue())


def snapshot(page, save_path=None):
    with page.expect_download() as download:
        button(page, "Exportar").click()
        button(page, "Exportar .wbs").click()
    if save_path:
        download.value.save_as(save_path)
    with ZipFile(download.value.path()) as archive:
        files = {name: archive.read(name) for name in archive.namelist()}
    assert loads(files["card.json"])["preview"]
    dialog = open_export(page)
    dialog.get_by_label("Alcance").select_option("scene:formula")
    with page.expect_download() as download:
        button(page, "Salvar PNG").click()
    return files, download.value.path().read_bytes()


def thumbnail_digest(image):
    expect(image).to_be_visible()
    return image.evaluate("""async img => {
      const bytes = await (await fetch(img.src)).arrayBuffer();
      return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
    }""")


def check_laser_presentation(browser, url, output, capture=False):
    with browser.new_context(viewport={"width": 1120, "height": 740}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.reject(new Error('sem tela cheia'));")
        open_file(page, url, laser_file())
        canvas = page.get_by_test_id("canvas")
        world = canvas.locator(":scope > g")
        items = canvas.locator("[data-item]")
        layer = page.locator(".presentation-laser-layer")
        point, trail = layer.locator("[data-laser-point]"), layer.locator("[data-laser-segment]")
        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        expect(button(page, "Desfazer")).to_be_disabled()
        panel = page.get_by_role("region", name="Cenas do quadro")
        button(page, "Cenas").click()
        thumb = button(panel, "Ir para cena Fórmula e figura").locator("img")
        preview = thumbnail_digest(thumb)
        button(panel, "Fechar cenas").click()
        before, original_png = snapshot(page)

        button(page, "Apresentar").click()
        expect_fit(page, SCENES[0]["rect"])
        clock = page.clock
        clock.install()
        bar = page.get_by_role("region", name="Apresentação por cenas")
        index = bar.get_by_label("Índice de cenas")
        laser = button(bar, "Apontador laser")
        fitted = world.get_attribute("transform")
        expect(laser).to_have_attribute("aria-pressed", "false")
        canvas.press("l")
        expect(laser).to_have_attribute("aria-pressed", "true")
        page.mouse.move(316, 310)
        expect(point).to_have_count(1)
        if capture:
            page.screenshot(path=output / "laser-fundo-claro.png")
        page.mouse.down()
        page.mouse.move(779, 345, steps=8)
        page.mouse.up()
        expect(point).to_have_count(1)
        assert trail.count() > 1
        if capture:
            page.screenshot(path=output / "laser-fundo-escuro.png")
        expect(world).to_have_attribute("transform", fitted)
        expect(items).to_have_count(3)
        clock.run_for(580)
        expect(point).to_have_count(0)
        expect(trail).to_have_count(0)

        # Real Chromium pen input exercises the primary-pointer path and pointer capture.
        pen = context.new_cdp_session(page)
        pen.send("Input.dispatchMouseEvent", dict(type="mousePressed", pointerType="pen", x=620, y=260,
                                                  button="left", buttons=1, clickCount=1))
        pen.send("Input.dispatchMouseEvent", dict(type="mouseMoved", pointerType="pen", x=720, y=290, buttons=1))
        pen.send("Input.dispatchMouseEvent", dict(type="mouseReleased", pointerType="pen", x=720, y=290,
                                                  button="left", buttons=0, clickCount=1))
        expect(point).to_have_count(1)
        expect(world).to_have_attribute("transform", fitted)
        canvas.press("PageDown")
        expect(index).to_have_value("exemplo")
        expect(laser).to_have_attribute("aria-pressed", "true")
        expect(point).to_have_count(0)
        expect(trail).to_have_count(0)
        canvas.press("PageUp")
        expect_fit(page, SCENES[0]["rect"])
        page.mouse.move(535, 330)
        page.mouse.down(button="middle")
        page.mouse.move(590, 370, steps=4)
        page.mouse.up(button="middle")
        expect(world).not_to_have_attribute("transform", fitted)
        expect(point).to_have_count(0)
        canvas.press("0")
        expect(world).to_have_attribute("transform", fitted)

        page.emulate_media(reduced_motion="reduce")
        page.mouse.move(300, 330, steps=3)
        page.mouse.move(340, 345, steps=3)
        expect(point).to_have_count(1)
        expect(trail).to_have_count(0)
        static = point.locator("..")
        expect(static).to_have_attribute("opacity", "1")
        clock.run_for(155)
        expect(static).to_have_attribute("opacity", "1")
        clock.run_for(520)
        expect(point).to_have_count(0)
        page.mouse.move(354, 330)
        expect(point).to_have_count(1)
        page.evaluate("window.dispatchEvent(new Event('blur'))")
        expect(layer).to_have_count(0)
        expect(laser).to_have_attribute("aria-pressed", "false")

        laser.click()
        page.mouse.move(382, 332)
        expect(point).to_have_count(1)
        canvas.press("l")
        expect(layer).to_have_count(0)
        canvas.press("l")
        page.mouse.move(372, 332)
        expect(point).to_have_count(1)
        canvas.press("Escape")
        expect(layer).to_have_count(0)
        expect(items).to_have_count(3)
        expect(button(page, "Desfazer")).to_be_disabled()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        button(page, "Salvar").click()
        expect(button(page, "Salvar")).to_be_enabled()
        button(page, "Cenas").click()
        assert thumbnail_digest(thumb) == preview
        button(panel, "Fechar cenas").click()
        path = output / "laser-exportado.wbs"
        after, new_png = snapshot(page, path)
        assert before == after
        assert original_png == new_png
        assert not errors, errors
        with browser.new_context() as fresh:
            reopened = fresh.new_page()
            open_file(reopened, url, str(path))
            expect(reopened.get_by_test_id("canvas").locator("[data-item]")).to_have_count(3)
            expect(reopened.locator(".presentation-laser-layer")).to_have_count(0)


def check_laser_fullscreen(browser, url):
    with browser.new_context(viewport={"width": 940, "height": 700}) as context:
        page = context.new_page()
        open_file(page, url, lesson_file())
        canvas = page.get_by_test_id("canvas")
        laser = button(page, "Apontador laser")
        button(page, "Apresentar").click()
        native = page.evaluate("document.fullscreenEnabled")
        if native:
            page.wait_for_function("document.fullscreenElement === document.documentElement")
        laser.click()
        page.mouse.move(372, 255)
        expect(page.locator("[data-laser-point]")).to_have_count(1)
        if native:
            page.evaluate("document.exitFullscreen()")
        else:
            canvas.press("Escape")
        expect(laser).to_have_count(0)
        expect(page.locator(".presentation-laser-layer")).to_have_count(0)
        button(page, "Apresentar").click()
        expect(laser).to_have_attribute("aria-pressed", "false")
