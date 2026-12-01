"""Navegação isolada pelos extremos do quadro com mouse, toque e teclado."""
from playwright.sync_api import expect

from png_smoke import wbs_file
from presentation_annotations_smoke import export_board
from scenes_smoke import button, open_file


LEFT = (-6750, -1720)
RIGHT = (7460, 1200)
CURRENT = """() => {
    const svg = document.querySelector('.drawing');
    const m = svg.getScreenCTM().inverse().multiply(svg.querySelector(':scope > g').getScreenCTM());
    return {x: (svg.clientWidth / 2 - m.e) / m.a, y: (svg.clientHeight / 2 - m.f) / m.a,
      zoom: m.a, w: svg.clientWidth, h: svg.clientHeight};
}"""


def atlas():
    def shape(id, x, y):
        return dict(id=id, kind="shape", x=x, y=y, w=180, h=90, shape="process", label=id, color="#394ad0")

    items = [shape("enunciado", -6830, -1765), shape("dados", -6500, -1670), shape("resolucao", 7380, 1155),
             dict(id="seta", kind="edge", **{"from": "enunciado", "to": "dados"}, color="#394ad0"),
             dict(id="imagem", kind="image", x=7530, y=1220, w=70, h=90, alt="Foto", asset="foto")]
    document = dict(format="WhiteboardStruct", version=1, camera=dict(x=LEFT[0], y=LEFT[1], zoom=1),
                    board=dict(id="atlas-teste", title="Aula em dois extremos", created="2026-01-01T00:00:00Z",
                               grid=False, items=items, assets={"foto": "image/png"}))
    return wbs_file(document), items


def view(page):
    return page.evaluate(CURRENT)


def wait_camera(page, x, y, radius=120):
    page.wait_for_function("""([worldX, worldY, radius]) => {
        const {x,y} = (""" + CURRENT + """)();
        return Math.abs(x - worldX) < radius && Math.abs(y - worldY) < radius;
    }""", arg=[x, y, radius])


def minimap_point(surface, current, world):
    return surface.evaluate("""(surface, [camera, [x,y]]) => {
        const v = surface.querySelector('[data-minimap-viewport]');
        const rect = surface.getBoundingClientRect(), svg = v.ownerSVGElement.viewBox.baseVal;
        const w = Number(v.getAttribute('width')), h = Number(v.getAttribute('height'));
        const worldScale = Math.min(w * camera.zoom / camera.w, h * camera.zoom / camera.h);
        return [rect.left + (Number(v.getAttribute('x')) + w / 2 + (x-camera.x)*worldScale) * rect.width / svg.width,
                rect.top + (Number(v.getAttribute('y')) + h / 2 + (y-camera.y)*worldScale) * rect.height / svg.height];
    }""", [current, list(world)])


def check_minimap(browser, url, output):
    file, items = atlas()
    with browser.new_context(viewport={"width": 1200, "height": 830}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        open_file(page, url, file)
        toggle = button(page, "Minimapa")
        panel = page.get_by_role("region", name="Minimapa do quadro")
        surface = panel.get_by_role("application", name="Navegar pelo minimapa")
        rect = surface.locator("[data-minimap-viewport]")
        expect(panel).to_have_count(0)
        toggle.click()
        expect(surface).to_be_focused()
        expect(toggle).to_have_attribute("aria-expanded", "true")
        expect(panel.locator("img,image")).to_have_count(0)
        assert panel.locator("canvas").evaluate("""c => c.getContext('2d').getImageData(0,0,c.width,c.height)
            .data.some((v, i) => i % 4 === 3 && v > 0)""")
        page.mouse.click(*minimap_point(surface, view(page), RIGHT))
        wait_camera(page, *RIGHT)
        start = view(page)
        x, y = minimap_point(surface, start, (start["x"], start["y"]))
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 10, y + 38, steps=10)
        expect(surface).to_have_attribute("data-dragging", "true")
        assert view(page)["y"] > RIGHT[1] + 1700
        page.mouse.up()
        expect(surface).not_to_have_attribute("data-dragging", "true")
        assert view(page)["zoom"] == start["zoom"]
        assert view(page)["y"] > RIGHT[1] + 1700

        page.mouse.click(*minimap_point(surface, view(page), LEFT))
        wait_camera(page, *LEFT)
        zoomed = float(rect.get_attribute("width"))
        button(page, "Aumentar zoom").click()
        expect(button(page, "Restaurar zoom de 100%")).to_have_text("125%")
        assert float(rect.get_attribute("width")) < zoomed
        prior = rect.get_attribute("width")
        page.set_viewport_size({"width": 1030, "height": 680})
        expect(rect).not_to_have_attribute("width", prior)
        before = view(page)
        surface.press("ArrowRight")
        assert view(page)["x"] > before["x"]
        surface.press("0")
        fit = view(page)
        assert fit["x"] - fit["w"] / (2 * fit["zoom"]) < LEFT[0]
        assert fit["x"] + fit["w"] / (2 * fit["zoom"]) > RIGHT[0]
        surface.press("Escape")
        expect(panel).to_have_count(0)
        expect(toggle).to_be_focused()
        expect(button(page, "Desfazer")).to_be_disabled()
        exported = export_board(page, output / "minimapa.wbs")
        assert exported["board"]["items"] == items
        assert not errors, errors


def check_touch_minimap(browser, url):
    file, items = atlas()
    with browser.new_context(viewport={"width": 390, "height": 820}, has_touch=True, is_mobile=True) as context:
        page = context.new_page()
        open_file(page, url, file)
        toggle = button(page, "Minimapa")
        panel = page.get_by_role("region", name="Minimapa do quadro")
        surface = panel.get_by_role("application", name="Navegar pelo minimapa")
        expect(toggle).to_be_in_viewport(ratio=0.99)
        toggle.tap()
        expect(panel).to_be_in_viewport(ratio=0.99)
        button(panel, "Recolher minimapa").tap()
        expect(panel).to_have_count(0)
        toggle.tap()
        page.touchscreen.tap(*minimap_point(surface, view(page), RIGHT))
        wait_camera(page, *RIGHT, radius=190)
        x, y = minimap_point(surface, view(page), (view(page)["x"], view(page)["y"]))
        cdp = context.new_cdp_session(page)
        cdp.send("Input.dispatchTouchEvent", dict(type="touchStart", touchPoints=[dict(x=x, y=y)]))
        for step in range(1, 5):
            cdp.send("Input.dispatchTouchEvent", dict(type="touchMove", touchPoints=[dict(x=x-7*step, y=y-4*step)]))
        cdp.send("Input.dispatchTouchEvent", dict(type="touchEnd", touchPoints=[]))
        expect(surface).not_to_have_attribute("data-dragging", "true")
        assert view(page)["x"] < RIGHT[0] - 1250
        expect(page.get_by_test_id("canvas").locator("[data-item]")).to_have_count(len(items))
        expect(button(page, "Desfazer")).to_be_disabled()
        surface.press("Escape")
        expect(panel).to_have_count(0)

        page.goto(url)
        button(page, "Abrir biblioteca").tap()
        button(page, "Novo quadro").tap()
        toggle.tap()
        expect(panel.get_by_text("Quadro vazio")).to_be_visible()
        initial = view(page)["x"]
        surface.press("ArrowLeft")
        assert view(page)["x"] < initial
        button(panel, "Enquadrar pelo minimapa").tap()
        wait_camera(page, 0, 0, radius=1)
        canvas = page.get_by_test_id("canvas")
        page.touchscreen.tap(180, 260)
        expect(canvas.locator('[data-kind="ink"]')).to_have_count(1)
        expect(panel.get_by_text("Quadro vazio")).to_have_count(0)
        surface.press("0")
        expect(canvas.locator('[data-kind="ink"]')).to_have_count(1)
