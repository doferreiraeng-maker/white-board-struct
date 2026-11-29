"""Edição das molduras sem mover objetos, com persistência e recorte PNG."""
from io import BytesIO
import json
from struct import unpack
from zipfile import ZipFile

from playwright.sync_api import expect

from png_smoke import open_export
from scenes_smoke import button, lesson_file, open_file, sample_preview


def coordinates(canvas, points):
    return canvas.evaluate("""(svg, points) => {
      const m = svg.querySelector(':scope > g').getScreenCTM();
      return points.map(([x,y]) => { const p = new DOMPoint(x,y).matrixTransform(m); return [p.x,p.y]; });
    }""", points)


def drag(page, canvas, start, end):
    p1, p2 = coordinates(canvas, [start, end])
    page.mouse.move(*p1)
    page.mouse.down()
    page.mouse.move(*p2, steps=10)
    page.mouse.up()


def rectangle(mark):
    return [float(mark.get_attribute(key)) for key in ("x", "y", "width", "height")]


def near(actual, expected):
    assert all(abs(a - b) < 0.6 for a, b in zip(actual, expected)), (actual, expected)


def check_scene_frames(browser, url, output):
    original = lesson_file()
    with browser.new_context(viewport={"width": 1200, "height": 860}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        open_file(page, url, original)
        canvas = page.get_by_test_id("canvas")
        group = canvas.locator(":scope > g")
        frame = canvas.locator("[data-scene-frame]")
        panel = page.get_by_role("region", name="Cenas do quadro")
        toolbar = page.get_by_role("region", name="Edição de moldura")
        adjust = button(panel, "Ajustar moldura de Quadro de forças")
        preview = button(panel, "Ir para cena Quadro de forças").locator("img")
        button(page, "Selecionar").click()
        canvas.locator('[data-item="a"]').click()
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)
        button(page, "Cenas").click()
        button(panel, "Desenhar moldura").click()
        expect(button(toolbar, "Usar moldura")).to_be_disabled()
        page.mouse.click(*coordinates(canvas, [[-940, -100]])[0])
        expect(frame).to_have_count(0)
        drag(page, canvas, [-700, 100], [-940, -100])
        near(rectangle(frame), [-940, -100, 240, 200])
        canvas.press("Enter")
        name = page.get_by_role("dialog", name="Nova cena")
        name.get_by_label("Nome da cena").fill("Quadro de forças")
        button(name, "Salvar cena").click()
        initial_preview = sample_preview(preview, [])
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)

        camera_before = group.get_attribute("transform")
        adjust.click()
        original_rect = rectangle(frame)
        drag(page, canvas, [-850, 0], [-825, 10])
        near(rectangle(frame), [original_rect[0] + 25, original_rect[1] + 10, *original_rect[2:]])
        canvas.press("Escape")
        expect(frame).to_have_count(0)
        expect(group).to_have_attribute("transform", camera_before)
        assert sample_preview(preview, []) == initial_preview

        adjust.click()
        near(rectangle(frame), original_rect)
        drag(page, canvas, [-700, 100], [-740, 68])
        near(rectangle(frame), [-940, -100, 200, 168])
        visible_rect = rectangle(frame)
        old_camera = group.get_attribute("transform")
        button(toolbar, "Mover vista").click()
        drag(page, canvas, [-870, 0], [-900, 0])
        expect(group).not_to_have_attribute("transform", old_camera)
        assert rectangle(frame) == visible_rect
        button(toolbar, "Coordenadas").click()
        numbers = page.get_by_role("dialog", name="Coordenadas da moldura")
        width = numbers.get_by_label("Largura da moldura")
        width.fill("0")
        expect(button(numbers, "Usar coordenadas")).to_be_disabled()
        for label, value in zip(("X da moldura", "Y da moldura", "Largura da moldura", "Altura da moldura"),
                                ("-910", "-52", "560", "104")):
            numbers.get_by_label(label).fill(value)
        button(numbers, "Usar coordenadas").click()
        assert rectangle(frame) == [-910, -52, 560, 104]
        button(toolbar, "Aplicar moldura").click()
        expect(frame).to_have_count(0)
        assert sample_preview(preview, []) == [160, 30]
        expect(canvas.locator("[data-item]")).to_have_count(4)

        # Vários ajustes antes de aplicar ocupam um único passo do histórico.
        button(page, "Desfazer").click()
        assert sample_preview(preview, []) == initial_preview
        button(page, "Refazer").click()
        assert sample_preview(preview, []) == [160, 30]
        export = open_export(page)
        export.get_by_label("Alcance").select_option(label="1. Quadro de forças")
        expect(export.get_by_text("560 × 104 px", exact=True)).to_be_visible()
        with page.expect_download() as raster:
            button(export, "Salvar PNG").click()
        png = output / raster.value.suggested_filename
        raster.value.save_as(png)
        assert unpack(">II", png.read_bytes()[16:24]) == (560, 104)

        button(page, "Exportar").click()
        document = page.get_by_role("dialog", name="Exportar quadro")
        with page.expect_download() as copy:
            button(document, "Exportar .wbs").click()
        portable = output / "aula-moldura-editada.wbs"
        copy.value.save_as(portable)
        with ZipFile(portable) as zip_file, ZipFile(BytesIO(original["buffer"])) as original_zip:
            saved = json.loads(zip_file.read("board.json"))["board"]
            assert saved["items"] == json.loads(original_zip.read("board.json"))["board"]["items"]
            assert saved["scenes"][0]["rect"] == dict(x=-910, y=-52, w=560, h=104)
        assert not errors, errors

    with browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True) as context:
        page = context.new_page()
        open_file(page, url, str(portable))
        button(page, "Cenas").tap()
        button(page, "Ajustar moldura de Quadro de forças").tap()
        toolbar = page.get_by_role("region", name="Edição de moldura")
        assert toolbar.evaluate("el => el.scrollWidth <= el.clientWidth")
        canvas = page.get_by_test_id("canvas")
        frame = canvas.locator("[data-scene-frame]")
        p1, p2 = coordinates(canvas, [[-630, 0], [-600, 15]])
        touch = context.new_cdp_session(page)
        def contact(event, points):
            touch.send("Input.dispatchTouchEvent", {"type": event,
                       "touchPoints": [{"x": x, "y": y, "id": 1} for x, y in points]})
        for event, points in (("touchStart", [p1]), ("touchMove", [p2]), ("touchEnd", [])):
            contact(event, points)
        near(rectangle(frame), [-880, -37, 560, 104])
        button(toolbar, "Aplicar moldura").tap()
        expect(frame).to_have_count(0)
        expect(canvas.locator("[data-item]")).to_have_count(4)
