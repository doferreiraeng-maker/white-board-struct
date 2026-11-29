"""Cenas nomeadas, histórico e reenquadramento do mesmo .wbs em outra proporção."""
from io import BytesIO
import json
from zipfile import ZipFile

from playwright.sync_api import expect


def button(where, name):
    return where.get_by_role("button", name=name, exact=True)


def lesson_file():
    shapes = [
        dict(id=key, kind="shape", shape="process", x=x - 50, y=-40, w=100, h=80,
             label=title, color="#394ad0")
        for key, title, x in (("a", "Enunciado", -850), ("b", "Resolução", 0),
                              ("c", "Revisão", 850), ("shared", "Dados comuns", -430))
    ]
    document = dict(format="WhiteboardStruct", version=1, camera=dict(x=-850, y=0, zoom=1),
                    board=dict(id="cenas-teste", created="2026-01-01T00:00:00Z",
                               title="Aula em três cenas", grid=True, items=shapes))
    data = BytesIO()
    with ZipFile(data, "w") as archive:
        archive.writestr("board.json", json.dumps(document))
    return dict(name="aula-roteiro.wbs", mimeType="application/zip", buffer=data.getvalue())


def open_file(page, url, source):
    page.goto(url)
    page.set_default_timeout(7000)
    button(page, "Abrir biblioteca").click()
    page.get_by_label("Abrir arquivo de quadro").set_input_files(source)
    expect(page.get_by_test_id("canvas")).to_be_visible()


def check_scenes(browser, url, output):
    with browser.new_context(viewport={"width": 1200, "height": 860}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        open_file(page, url, lesson_file())
        canvas = page.get_by_test_id("canvas")
        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        toggle = button(page, "Cenas")
        panel = page.get_by_role("region", name="Cenas do quadro")
        order = panel.locator(".scene-title")
        toggle.click()
        expect(panel.get_by_text("Nenhuma cena criada.")).to_be_visible()
        button(panel, "Capturar vista atual").click()
        dialog = page.get_by_role("dialog", name="Nova cena")
        expect(button(dialog, "Salvar cena")).to_be_disabled()
        dialog.get_by_label("Nome da cena").fill("Não gravar")
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(panel.get_by_text("Nenhuma cena criada.")).to_be_visible()

        def capture(title):
            button(panel, "Capturar vista atual").click()
            expect(dialog.get_by_label("Nome da cena")).to_be_focused()
            dialog.get_by_label("Nome da cena").fill(title)
            button(dialog, "Salvar cena").click()
            expect(button(panel, "Ir para cena " + title)).to_be_visible()

        capture("Enunciado")
        expect(page.locator(".doc-title small")).to_have_text("Alterações por salvar")
        for title in ("Resolução", "Revisão"):
            button(panel, "Fechar cenas").click()
            button(page, "Mover quadro").click()
            page.mouse.move(1052, 420)
            page.mouse.down()
            page.mouse.move(202, 420, steps=10)
            page.mouse.up()
            toggle.click()
            capture(title)
        expect(order).to_have_text(["Enunciado", "Resolução", "Revisão"])
        button(panel, "Renomear cena Resolução").click()
        edit = page.get_by_role("dialog", name="Renomear cena")
        edit.get_by_label("Nome da cena").fill("Resolução de esforços")
        edit.get_by_label("Nome da cena").press("Enter")
        review = button(panel, "Ir para cena Revisão")
        review.press("Alt+ArrowUp")
        expect(order).to_have_text(["Enunciado", "Revisão", "Resolução de esforços"])
        expect(review).to_be_focused()
        review.press("Delete")
        expect(order).to_have_count(3)
        button(panel, "Excluir cena Revisão").click()
        expect(order).to_have_text(["Enunciado", "Resolução de esforços"])
        expect(canvas.locator("[data-item]")).to_have_count(4)
        button(panel, "Ir para cena Resolução de esforços").press("Control+z")
        expect(order).to_have_text(["Enunciado", "Revisão", "Resolução de esforços"])
        button(panel, "Ir para cena Enunciado").press("Escape")
        expect(panel).to_have_count(0)
        expect(toggle).to_be_focused()

        toggle.click()
        button(panel, "Ir para cena Enunciado").click()
        expect(panel).to_have_count(0)
        expect(canvas).to_be_focused()
        assert abs(canvas.locator('[data-item="a"]').bounding_box()["x"] - 550) < 2
        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        button(page, "Voltar para Meus quadros").click()
        page.locator(".board-card").filter(has_text="Aula em três cenas").click()
        toggle.click()
        expect(order).to_have_text(["Enunciado", "Revisão", "Resolução de esforços"])
        button(page, "Exportar").click()
        export = page.get_by_role("dialog", name="Exportar quadro")
        with page.expect_download() as download:
            button(export, "Exportar .wbs").click()
        copied = output / "aula-com-cenas.wbs"
        download.value.save_as(copied)
        with ZipFile(copied) as archive:
            document = json.loads(archive.read("board.json"))
        assert document["version"] == 3
        assert [s["title"] for s in document["board"]["scenes"]] == [
            "Enunciado", "Revisão", "Resolução de esforços"]
        rect = document["board"]["scenes"][1]["rect"]
        assert rect["x"] > 0 and rect["y"] < 0 and rect["w"] == 1200
        assert len(document["board"]["items"]) == 4
        assert not errors, errors

    with browser.new_context(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True) as context:
        page = context.new_page()
        open_file(page, url, str(copied))
        button(page, "Cenas").tap()
        panel = page.get_by_role("region", name="Cenas do quadro")
        expect(panel.locator(".scene-title")).to_have_text(["Enunciado", "Revisão", "Resolução de esforços"])
        assert panel.evaluate("el => el.scrollWidth <= el.clientWidth")
        button(panel, "Ir para cena Revisão").tap()
        expect(panel).to_have_count(0)
        canvas = page.get_by_test_id("canvas")
        position = canvas.evaluate("""(svg, rect) => {
          const view = svg.getBoundingClientRect();
          const matrix = svg.querySelector(':scope > g').getScreenCTM();
          const a = new DOMPoint(rect.x, rect.y).matrixTransform(matrix);
          const b = new DOMPoint(rect.x + rect.w, rect.y + rect.h).matrixTransform(matrix);
          return [a.x - view.left, a.y - view.top, view.right - b.x, view.bottom - b.y];
        }""", rect)
        assert all(gap > -1 for gap in position), position
        assert abs(position[0] - position[2]) < 1 and abs(position[1] - position[3]) < 1, position
