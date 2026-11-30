"""Insere, edita, duplica e reabre notas com tinta que pertence ao papel."""
from base64 import b64encode
from json import loads
from zipfile import ZipFile

from playwright.sync_api import expect

from png_smoke import open_export
from presentation_annotations_smoke import at, export_board
from scenes_smoke import button, open_file


VIEW = {"width": 1300, "height": 880}
LONG = ("Ação, reação e equilíbrio da ligação sob carga excêntrica.\n\n"
        "Indeslocabilidadehiperestática — conferir a conclusão ∑M = 0.")
TITLE = "Hipótese Δ\nApoio sem deslocamento"


def trace(page, points):
    page.mouse.move(*points[0])
    page.mouse.down()
    for point in points[1:]:
        page.mouse.move(*point, steps=6)
    page.mouse.up()


def inspect_colors(page, data, paper_colors):
    return page.evaluate("""async ([data, papers]) => {
        const image = await createImageBitmap(await (await fetch(data)).blob());
        const cv = document.createElement('canvas');
        cv.width = image.width; cv.height = image.height;
        const ctx = cv.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
        const counts = papers.map(() => 0);
        let coral = 0, text = 0;
        for (let i = 0; i < pixels.length; i += 4) {
            const [r, g, b, a] = pixels.subarray(i, i+4);
            if (a < 180) continue;
            for (let n = 0; n < papers.length; n++) {
                const [rr, gg, bb] = papers[n];
                if (Math.abs(r - rr) + Math.abs(g - gg) + Math.abs(b - bb) < 18) counts[n]++;
            }
            // WebP blends the tiny stroke with paper at thumbnail scale. The border is yellower.
            if (r > 160 && g < 185 && r - g > 45 && Math.abs(g - b) < 43) coral++;
            if (r < 80 && g < 90 && b < 125) text++;
        }
        return { counts, coral, text };
    }""", [data, paper_colors])


def check_notes(browser, url, output):
    path = output / "hipoteses.wbs"
    with browser.new_context(viewport=VIEW, accept_downloads=True,
                             permissions=["clipboard-read", "clipboard-write"]) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        button(page, "Novo quadro").click()
        canvas = page.get_by_test_id("canvas")
        notes = canvas.locator('[data-kind="note"]')
        free = canvas.locator('[data-kind="ink"]')
        selected = canvas.locator('[data-selection-box]')
        field = page.get_by_role("textbox", name="Texto da nota")
        undo = button(page, "Desfazer")

        canvas.press("n")
        page.mouse.click(280, 240)
        expect(field).to_be_focused()
        expect(notes).to_have_count(1)
        field.press("Escape")
        expect(notes).to_have_count(0)
        expect(undo).to_be_disabled()

        def add(paper, x, y, text, paste=False):
            button(page, "Nota " + paper).click()
            page.mouse.click(x, y)
            expect(field).to_be_focused()
            expect(field).to_have_value("")
            if paste:
                page.evaluate("text => navigator.clipboard.writeText(text)", text)
                field.press("Control+v")
                expect(field).to_have_value(text)
            else:
                field.fill(text)
            field.press("Control+Enter")
            expect(field).to_have_count(0)
            return notes.last.get_attribute("data-item")

        a_id = add("amarela", 280, 240, "Hipótese")
        b_id = add("azul-clara", 815, 205, LONG, paste=True)
        c_id = add("rosa", 815, 635, "")
        expect(notes).to_have_count(3)
        a, b, c = (canvas.locator(f'[data-item="{id}"]') for id in (a_id, b_id, c_id))
        expect(a.locator("[data-note-paper]")).to_have_attribute("fill", "#fff1b8")
        expect(b.locator("[data-note-paper]")).to_have_attribute("fill", "#dceefb")
        expect(c.locator("[data-note-paper]")).to_have_attribute("fill", "#fbe2eb")
        paper = b.locator("[data-note-paper]")
        assert float(paper.get_attribute("height")) > float(c.locator("[data-note-paper]").get_attribute("height"))
        assert "".join(b.locator("tspan").all_text_contents()).replace("\u00a0", "") == LONG.replace("\n", "")
        assert b.evaluate("""el => {
            const text = el.querySelector('text'), box = text.getBBox();
            return text.parentNode.transform.baseVal.getItem(0).matrix.f + box.y + box.height <
              Number(el.querySelector('[data-note-paper]').getAttribute('height'));
        }""")

        canvas.press("v")
        page.mouse.click(*at(a, 75, 73))
        canvas.press("Enter")
        field.fill(TITLE)
        field.press("Control+Enter")
        expect(a.locator("tspan").first).to_have_text("Hipótese Δ")
        grip = canvas.locator('[data-resize="note"]').bounding_box()
        assert grip
        x, y = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
        trace(page, [(x, y), (x - 44, y)])
        expect(a.locator("[data-note-paper]")).to_have_attribute("width", "195")
        undo.click()
        expect(a.locator("[data-note-paper]")).to_have_attribute("width", "239")

        canvas.press("p")
        button(page, "Cor Azul").click()
        trace(page, [at(a, -93, 118), at(a, 288, 118)])
        expect(free).to_have_count(1)
        expect(a.locator("[data-note-ink]")).to_have_count(0)
        button(page, "Cor Coral").click()
        trace(page, [at(a, *p) for p in [(12, 38), (45, 20), (112, 21), (141, 39), (105, 52), (42, 53), (12, 38)]])
        mark = a.locator("[data-note-ink]")
        expect(mark).to_have_count(1)
        expect(free).to_have_count(1)
        mark_id = mark.get_attribute("data-note-ink")
        local = mark.get_attribute("transform")
        assert local == "translate(12 38)", local

        canvas.press("v")
        page.mouse.click(*at(a, 80, 91))
        button(page, "Bloquear").click()
        canvas.press("p")
        button(page, "Cor Azul").click()
        trace(page, [at(a, 100, 93), at(a, 172, 99)])
        expect(free).to_have_count(2)
        expect(mark).to_have_count(1)
        canvas.press("e")
        page.mouse.click(*at(a, 12, 38))
        expect(mark).to_have_count(1)
        canvas.press("v")
        page.mouse.click(*at(a, 75, 74))
        button(page, "Desbloquear").click()

        old_free = free.evaluate_all("items => items.map(i => i.getAttribute('transform'))")
        sx, sy = at(mark, 0, 0)
        dx, dy = at(a, 79, 74)
        trace(page, [(dx, dy), (dx + 34, dy + 180)])
        expect(mark).to_have_attribute("transform", local)
        assert at(mark, 0, 0) == [sx + 34, sy + 180]
        assert free.evaluate_all("items => items.map(i => i.getAttribute('transform'))") == old_free

        canvas.press("e")
        trace(page, [at(mark, 0, 0), at(a, 56, 83)])
        expect(mark).to_have_count(0)
        expect(notes).to_have_count(3)
        undo.click()
        expect(mark).to_have_attribute("data-note-ink", mark_id)

        button(page, "Laço de seleção").click()
        trace(page, [at(a, *p) for p in [(-10, -10), (250, -10), (250, 142), (-10, 142), (-10, -10)]])
        expect(selected).to_have_attribute("data-selection-box", "1")
        canvas.press("Control+d")
        expect(notes).to_have_count(4)
        copy_id = notes.last.get_attribute("data-item")
        copy = canvas.locator(f'[data-item="{copy_id}"]')
        copy_mark = copy.locator("[data-note-ink]")
        expect(copy_mark).to_have_attribute("transform", local)
        assert copy_mark.get_attribute("data-note-ink") != mark_id
        px, py = at(copy, 100, 84)
        trace(page, [(px, py), (px + 258, py + 125)])
        button(page, "Selecionar").click()
        page.mouse.click(*at(b, 75, 70))
        page.keyboard.down("Shift")
        page.mouse.click(*at(c, 78, 74))
        page.keyboard.up("Shift")
        expect(selected).to_have_attribute("data-selection-box", "2")
        button(page, "Agrupar").click()
        group = b.get_attribute("data-group")
        assert group and c.get_attribute("data-group") == group

        page.mouse.click(*at(copy, 110, 80))
        expect(selected).to_have_attribute("data-selection-box", "1")
        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        archive = export_board(page, path)
        assert archive["version"] == 8
        objects = {i["id"]: i for i in archive["board"]["items"]}
        assert [objects[i]["paper"] for i in (a_id, b_id, c_id)] == ["yellow", "blue", "pink"]
        assert [objects[i]["text"] for i in (a_id, b_id, c_id, copy_id)] == [TITLE, LONG, "", TITLE]
        assert objects[a_id]["ink"][0]["id"] == mark_id
        assert objects[copy_id]["ink"][0]["points"] == objects[a_id]["ink"][0]["points"]
        assert sum(i["kind"] == "ink" for i in objects.values()) == 2

        with ZipFile(path) as z:
            preview = loads(z.read("card.json"))["preview"]
        thumb = inspect_colors(page, preview, [[255, 241, 184], [220, 238, 251], [251, 226, 235]])
        assert all(n > 100 for n in thumb["counts"]) and thumb["coral"] > 10 and thumb["text"] > 10, thumb
        png = open_export(page)
        png.get_by_label("Alcance").select_option("selection")
        png.get_by_label("Fundo").select_option("transparent")
        with page.expect_download() as download:
            button(png, "Salvar PNG").click()
        png_url = "data:image/png;base64," + b64encode(download.value.path().read_bytes()).decode()
        bitmap = inspect_colors(page, png_url, [[255, 241, 184]])
        assert bitmap["counts"][0] > 1000 and bitmap["coral"] > 100 and bitmap["text"] > 100, bitmap
        assert not errors, errors

    with browser.new_context(viewport=VIEW) as context:
        page = context.new_page()
        open_file(page, url, str(path))
        canvas = page.get_by_test_id("canvas")
        a, b, c, copy = (canvas.locator(f'[data-item="{id}"]') for id in (a_id, b_id, c_id, copy_id))
        for id, note in zip((a_id, b_id, c_id, copy_id), (a, b, c, copy)):
            item = objects[id]
            x, y = (f"{item[key]:g}" for key in ("x", "y"))
            expect(note).to_have_attribute("transform", f"translate({x} {y})")
        expect(b).to_have_attribute("data-group", group)
        expect(c).to_have_attribute("data-group", group)
        expect(copy.locator("[data-note-ink]")).to_have_count(1)
        canvas.press("v")
        page.mouse.click(*at(a, 76, 73))
        canvas.press("Delete")
        expect(a).to_have_count(0)
        expect(copy.locator("[data-note-ink]")).to_have_count(1)
        canvas.press("Control+z")
        expect(a.locator("[data-note-ink]")).to_have_attribute("data-note-ink", mark_id)
        expect(copy.locator("[data-note-ink]")).to_have_count(1)
        page.mouse.click(*at(copy, 78, 78))
        button(page, "Editar nota").click()
        field = page.get_by_role("textbox", name="Texto da nota")
        expect(field).to_have_value(TITLE)
        field.fill("Síntese da turma")
        field.press("Control+Enter")
        expect(copy.locator("tspan")).to_have_text("Síntese da turma")
        expect(a.locator("tspan").first).to_have_text("Hipótese Δ")
        button(page, "Nota verde-clara").click()
        expect(copy.locator("[data-note-paper]")).to_have_attribute("fill", "#dff2d8")
        expect(a.locator("[data-note-paper]")).to_have_attribute("fill", "#fff1b8")
        button(page, "Desfazer").click()
        expect(copy.locator("[data-note-paper]")).to_have_attribute("fill", "#fff1b8")
