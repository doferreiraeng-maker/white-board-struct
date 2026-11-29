"""Mesma hierarquia em lista e no quadro, colagem e histórico."""
import json
import re
from zipfile import ZipFile

from playwright.sync_api import expect
from mind_map_smoke import button, name_topic


def check_outline(browser, url, output):
    with browser.new_context(viewport={"width": 1280, "height": 850},
                             permissions=["clipboard-read", "clipboard-write"], accept_downloads=True) as ctx:
        page = ctx.new_page()
        page.set_default_timeout(6500)
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        button(page, "Novo quadro").click()
        canvas = page.get_by_test_id("canvas")
        button(page, "Mapa mental").click()
        canvas.click(position={"x": 550, "y": 350})
        name_topic(page, "Aula")
        button(page, "Adicionar ramo").click()
        name_topic(page, "Abertura")

        tree = page.get_by_role("tree", name="Tópicos do mapa", exact=True)
        diagram = canvas.get_by_role("tree", name="Mapa mental: Aula", exact=True)

        def row(label):
            return tree.get_by_role("treeitem", name=label, exact=True)

        def box(label):
            return diagram.get_by_role("treeitem", name=label, exact=True)

        def paste(target, text):
            page.evaluate("text => navigator.clipboard.writeText(text)", text)
            target.press("Control+v")

        ambiguous = "Solos\r\n        Granulometria\r\n        Classificação\r\n\r\nFundações"
        paste(box("Aula"), ambiguous)
        dialog = page.get_by_role("dialog", name="Importar roteiro")
        expect(dialog.get_by_role("alert")).to_contain_text("Linha 2")
        expect(button(page, "Importar 4 tópicos")).to_be_disabled()
        dialog.get_by_label("Espaços por nível").select_option("8")
        preview = dialog.get_by_role("list", name="Prévia da hierarquia")
        assert preview.locator("li").evaluate_all("entries => entries.map(e => e.dataset.level)") == ["1", "2", "2", "1"]
        expect(button(page, "Importar 4 tópicos")).to_be_enabled()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(box("Aula")).to_be_focused()
        expect(box("Solos")).to_have_count(0)

        paste(box("Aula"), "Solos\r\n\tGranulometria\r\n\tClassificação\r\n\r\nFundações")
        button(page, "Importar 4 tópicos").click()
        expect(box("Solos")).to_be_focused()
        expect(box("Granulometria")).to_have_attribute("aria-level", "3")
        source_id = box("Granulometria").get_attribute("data-topic")
        page.keyboard.press("Control+z")
        expect(box("Solos")).to_have_count(0)
        expect(box("Fundações")).to_have_count(0)
        expect(box("Abertura")).to_be_visible()
        page.keyboard.press("Control+Shift+z")
        expect(box("Granulometria")).to_have_attribute("data-topic", source_id)
        box("Solos").focus()
        button(page, "Tópicos").click()
        expect(row("Solos")).to_be_focused()

        row("Solos").press("Space")
        expect(row("Solos")).to_have_attribute("aria-expanded", "false")
        expect(row("Granulometria")).to_have_count(0)
        button(page, "Voltar ao mapa").click()
        expect(box("Solos")).to_be_focused()
        expect(box("Granulometria")).to_have_count(0)
        button(page, "Tópicos").click()
        row("Solos").press("ArrowRight")
        expect(row("Solos")).to_have_attribute("aria-expanded", "true")
        row("Solos").press("ArrowRight")
        expect(row("Granulometria")).to_be_focused()
        row("Granulometria").press("Alt+ArrowLeft")
        expect(row("Granulometria")).to_have_attribute("aria-level", "2")
        expect(row("Granulometria")).to_have_attribute("aria-posinset", "3")
        row("Granulometria").press("Alt+ArrowDown")
        expect(row("Granulometria")).to_have_attribute("aria-posinset", "4")
        button(page, "Subir tópico").click()
        expect(row("Granulometria")).to_have_attribute("aria-posinset", "3")

        button(page, "Voltar ao mapa").click()
        expect(box("Granulometria")).to_be_focused()
        expect(box("Granulometria")).to_have_attribute("data-topic", source_id)
        expect(box("Granulometria")).to_have_attribute("aria-level", "2")
        box("Granulometria").press("F2")
        title = page.get_by_role("textbox", name="Nome do tópico")
        paste(title, "Granulometria aplicada\nAula 1")
        expect(title).to_have_value("Granulometria aplicada\nAula 1")
        expect(dialog).to_have_count(0)
        title.press("Enter")
        renamed = re.compile(r"Granulometria aplicada\s+Aula 1")
        button(page, "Tópicos").click()
        expect(row(renamed)).to_have_attribute("data-topic", source_id)
        expect(row(renamed)).to_be_focused()

        row(renamed).press("Enter")
        name_topic(page, "Exercício")
        row("Exercício").press("Alt+ArrowRight")
        expect(row("Exercício")).to_have_attribute("aria-level", "3")
        row("Exercício").press("Control+Enter")
        name_topic(page, "Enunciado")
        expect(row("Enunciado")).to_have_attribute("aria-level", "4")

        paste(row("Solos"), "Peneiramento")
        button(page, "Importar 1 tópico").click()
        expect(row("Peneiramento")).to_be_focused()
        expect(row("Peneiramento")).to_have_attribute("aria-level", "3")
        page.keyboard.press("Control+z")
        expect(row("Peneiramento")).to_have_count(0)
        expect(row("Classificação")).to_be_visible()
        expect(row("Enunciado")).to_be_visible()

        listed = {r["id"]: r for r in tree.locator("[data-topic]").evaluate_all(
            """topics => topics.map(t => ({
              id: t.dataset.topic, level: t.getAttribute('aria-level'), position: t.getAttribute('aria-posinset')
            }))""")}
        button(page, "Voltar ao mapa").click()
        drawn = {r["id"]: r for r in diagram.locator("[data-topic]").evaluate_all(
            """topics => topics.map(t => ({
              id: t.dataset.topic, level: t.getAttribute('aria-level'), position: t.getAttribute('aria-posinset')
            }))""")}
        assert listed == drawn
        with page.expect_download() as exported:
            button(page, "Exportar").click()
            button(page, "Exportar .wbs").click()
        path = output / exported.value.suggested_filename
        exported.value.save_as(path)
        with ZipFile(path) as archive:
            manifest = json.loads(archive.read("board.json"))
        topics = next(i["topics"] for i in manifest["board"]["items"] if i["kind"] == "mind-map")
        by_label = {t["label"]: t for t in topics}
        assert by_label["Granulometria aplicada\nAula 1"]["id"] == source_id
        assert by_label["Granulometria aplicada\nAula 1"]["parentId"] == by_label["Aula"]["id"]
        assert by_label["Classificação"]["parentId"] == by_label["Solos"]["id"]
        assert by_label["Exercício"]["parentId"] == source_id
        assert by_label["Enunciado"]["parentId"] == by_label["Exercício"]["id"]

        # A regular paste with no map selected creates an independent outline only for multiline text.
        canvas.press("Escape")
        paste(canvas, "Uma frase")
        expect(dialog).to_have_count(0)
        paste(canvas, "Geometria\n  Seções")
        dialog.get_by_label("Título do novo mapa").fill("Segunda aula")
        button(page, "Importar 2 tópicos").click()
        second = canvas.get_by_role("tree", name="Mapa mental: Segunda aula")
        expect(second.get_by_role("treeitem", name="Seções", exact=True)).to_have_attribute("aria-level", "3")
        button(page, "Tópicos").click()
        page.set_viewport_size({"width": 390, "height": 844})
        expect(row("Geometria")).to_be_visible()
        assert tree.evaluate("tree => tree.scrollWidth <= tree.clientWidth")
        button(page, "Voltar ao mapa").click()
        page.keyboard.press("Control+z")
        expect(second).to_have_count(0)
        expect(diagram).to_be_visible()
        assert not errors, errors
