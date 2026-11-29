"""Seleção por área no quadro e laço temporário de caneta."""
import json
from io import BytesIO
from zipfile import ZipFile

from playwright.sync_api import expect


def open_selection_board(context, url, zoom):
    page = context.new_page()
    page.goto(url)
    page.get_by_role("button", name="Abrir biblioteca", exact=True).click()
    items = [
        dict(id=id, kind="shape", shape="process", label=id, color="#394ad0", x=x, y=y, w=35, h=26)
        for id, x, y in [("a", -130, -95), ("b", 62, 60), ("c", 65, -95), ("d", -128, 131)]
    ]
    items.append(dict(id="seta", kind="edge", **{"from": "a", "to": "b"}, color="#394ad0"))
    payload = BytesIO()
    with ZipFile(payload, "w") as archive:
        archive.writestr("board.json", json.dumps(dict(format="WhiteboardStruct", version=1,
            board=dict(id="qa", title="Seleção por área", created="2026-11-29T12:00:00Z", grid=False, items=items, assets={}),
            camera=dict(x=0, y=0, zoom=zoom))))
    page.get_by_label("Abrir arquivo de quadro").set_input_files(dict(
        name="selecao.wbs", mimeType="application/zip", buffer=payload.getvalue()))
    expect(page.locator("[data-kind=shape]")).to_have_count(4)
    return page


def screen(page, point):
    return page.locator("[data-item=a]").evaluate("""(el, point) => {
      const p = new DOMPoint(...point).matrixTransform(el.parentNode.getScreenCTM());
      return [p.x, p.y];
    }""", list(point))


LASSO = [(-151, -115), (-70, -115), (-70, 40), (115, 40), (115, 101), (-151, 101), (-151, -115)]


def check_area_selection(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 950}) as context:
        for zoom in (0.5, 2):
            page = open_selection_board(context, url, zoom)
            page.get_by_role("button", name="Laço de seleção").click()
            path = [screen(page, p) for p in LASSO]
            page.mouse.move(*path[0])
            page.mouse.down()
            for point in path[1:]:
                page.mouse.move(*point, steps=4)
            page.mouse.up()
            selection = page.locator("[data-selection-box]")
            expect(selection).to_have_attribute("data-selection-box", "3")
            page.keyboard.press("Delete")
            expect(page.locator("[data-item=c]")).to_have_count(1)
            expect(page.locator("[data-item=d]")).to_have_count(1)
            expect(page.locator("[data-kind=shape]")).to_have_count(2)
            page.keyboard.press("Control+z")
            expect(page.locator("[data-kind=shape]")).to_have_count(4)
            expect(page.locator("[data-kind=edge]")).to_have_count(1)
            page.close()

        page = open_selection_board(context, url, 1)
        pen = page.get_by_role("button", name="Caneta", exact=True)
        pen.click()
        page.get_by_role("button", name="Cor Azul", exact=True).click()
        cdp = context.new_cdp_session(page)

        def draw(points, button="right", cancel=None):
            mask = 2 if button == "right" else 1
            path = [screen(page, p) for p in points]
            def send(kind, p, key, buttons):
                cdp.send("Input.dispatchMouseEvent", dict(type=kind, x=p[0], y=p[1], button=key,
                         buttons=buttons, pointerType="pen", clickCount=int(kind != "mouseMoved")))
            send("mousePressed", path[0], button, mask)
            for point in path[1:]:
                send("mouseMoved", point, "none", mask)
            if cancel:
                cancel()
            send("mouseReleased", path[-1], button, 0)

        selection = page.locator("[data-selection-box]")
        ink = page.locator("[data-kind=ink]")
        for cancel in (lambda: page.keyboard.press("Escape"), lambda: page.evaluate("dispatchEvent(new Event('blur'))")):
            draw(LASSO, cancel=cancel)
            expect(selection).to_have_count(0)
            expect(ink).to_have_count(0)
            expect(pen).to_have_attribute("aria-pressed", "true")
        draw(LASSO)
        expect(selection).to_have_attribute("data-selection-box", "3")
        expect(ink).to_have_count(0)
        expect(pen).to_have_attribute("aria-pressed", "true")
        draw([(-180, 90), (-170, 89), (-155, 92)], "left")
        expect(selection).to_have_count(0)
        expect(ink.locator("path").last).to_have_attribute("stroke", "#2882b8")
