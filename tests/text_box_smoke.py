"""Quebra automática, edição nativa, exportação e largura legada das caixas de texto."""
from base64 import b64encode
from json import loads
from math import ceil
from zipfile import ZipFile

from playwright.sync_api import expect

from png_smoke import open_export
from scenes_smoke import button, open_file


TEXT = "Equilíbrio ∑F = 0. Ação e reação no apoio.\n\nIndeslocabilidadehiperestáticaemtreliças\nSíntese Δx²"


def rows(caption):
    return caption.locator("tspan").evaluate_all("""nodes => nodes.map(node => ({
        text: node.textContent === '\\u00a0' ? '' : node.textContent,
        x: Number(node.getAttribute('x')), y: Number(node.getAttribute('y')),
    }))""")


def pixels_by_row(receiver, data, baselines, scale):
    return receiver.evaluate("""async ([data, baselines, scale]) => {
        const image = await createImageBitmap(await (await fetch(data)).blob());
        const canvas = document.createElement('canvas');
        canvas.width = image.width; canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const {width: w, height: h} = canvas;
        const {data: px} = ctx.getImageData(0, 0, w, h);
        const rows = baselines.map(base => {
          let n = 0, left = w, right = 0;
          for (let y = Math.max(0, Math.floor(base - 22 * scale)); y < Math.min(h, Math.ceil(base + 6 * scale)); y++) {
            for (let x = 0; x < w; x++) {
              const i = 4 * (y * w + x);
              if (px[i+3] < 90 || px[i] > 170 || px[i+1] > 170) continue;
              // Count blue text, excluding the neutral grid now included in previews.
              if (px[i+2] - px[i] < 40 || px[i+2] - px[i+1] < 25) continue;
              n++; left = Math.min(left, x); right = Math.max(right, x);
            }
          }
          return [n, left, right];
        });
        return {w, h, rows};
    }""", [data, baselines, scale])


def check_text_boxes(browser, url, output):
    path = output / "questao-formatada.wbs"
    with browser.new_context(viewport={"width": 1160, "height": 800}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        button(page, "Novo quadro").click()
        canvas = page.get_by_test_id("canvas")
        caption = canvas.locator('[data-kind="text"]')
        hit = caption.locator("[data-text-box]")
        field = page.get_by_label("Texto no quadro")
        width = page.get_by_role("spinbutton", name="Largura da caixa de texto")
        align = page.get_by_label("Alinhamento do texto")
        select = canvas.locator('[data-selection-box="1"]')
        bold = button(page, "Negrito")
        italic = button(page, "Itálico")
        undo = button(page, "Desfazer")

        button(page, "Texto").click()
        page.get_by_label("Tamanho do texto").select_option("24")
        button(page, "Cor Azul").click()
        page.mouse.click(302, 245)
        field.fill(TEXT.split("\n")[0])
        field.press("End")
        field.press("Enter")
        field.press("Enter")
        page.keyboard.insert_text(TEXT.split("\n\n", 1)[1])
        expect(field).to_have_value(TEXT)
        field.press("Control+Enter")
        expect(field).to_have_count(0)
        expect(width).to_have_value("320")
        initial = rows(caption)

        # Horizontal resizing changes the preview and commits only one history entry.
        grip = canvas.locator('[data-resize="text"]').bounding_box()
        assert grip
        x, y = grip["x"] + grip["width"] / 2, grip["y"] + grip["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x - 180, y, steps=12)
        assert len(rows(caption)) > len(initial)
        page.mouse.up()
        expect(width).to_have_value("140")
        undo.click()
        expect(width).to_have_value("320")
        assert rows(caption) == initial
        button(page, "Refazer").click()
        expect(width).to_have_value("140")
        width.fill("193")
        width.press("Escape")
        expect(width).to_have_value("140")
        width.fill("150")
        width.press("Enter")
        expect(width).to_have_value("150")
        width.fill("")
        width.press("Enter")
        expect(caption.locator("tspan")).to_have_count(TEXT.count("\n") + 1)
        undo.click()
        expect(width).to_have_value("150")

        align.select_option("center")
        offset = rows(caption)[-1]["x"]
        assert offset > 0
        align.select_option("right")
        assert abs(rows(caption)[-1]["x"] - 2 * offset) < 0.01
        align.select_option("center")
        bold.click()
        italic.click()
        svg_text = caption.locator("text")
        expect(svg_text).to_have_attribute("font-weight", "700")
        expect(svg_text).to_have_attribute("font-style", "italic")
        undo.click()
        expect(svg_text).to_have_attribute("font-style", "normal")
        expect(svg_text).to_have_attribute("font-weight", "700")
        expect(align).to_have_value("center")
        button(page, "Refazer").click()
        styled = rows(caption)
        assert "".join(r["text"] for r in styled) == TEXT.replace("\n", "")

        canvas.press("Enter")
        expect(field).to_be_focused()
        expect(field).to_have_value(TEXT)
        expect(field).to_have_css("font-weight", "700")
        expect(field).to_have_css("font-style", "italic")
        expect(field).to_have_css("text-align", "center")
        expect(field).to_have_css("height", str(len(styled) * 30) + "px")
        assert field.evaluate("el => el.scrollHeight <= el.clientHeight + 1")
        page.keyboard.insert_text("Alteração provisória")
        field.press("Control+z")
        expect(field).to_have_value(TEXT)
        field.fill("Cancelar esta alteração")
        field.press("Escape")
        expect(field).to_have_count(0)
        assert rows(caption) == styled
        expect(svg_text).to_have_attribute("font-style", "italic")

        geometry = {key: float(hit.get_attribute(key)) for key in ("y", "width", "height")}
        assert abs(float(select.get_attribute("width")) - geometry["width"] - 10) < .01
        assert abs(float(select.get_attribute("height")) - geometry["height"] - 10) < .01

        button(page, "Salvar").click()
        expect(page.locator(".doc-title small")).to_have_text("Salvo na pasta")
        button(page, "Exportar").click()
        with page.expect_download() as download:
            button(page, "Exportar .wbs").click()
        download.value.save_as(path)
        with ZipFile(path) as package:
            manifest = loads(package.read("board.json"))
            preview = loads(package.read("card.json"))["preview"]
        assert manifest["version"] == 6
        stored, = manifest["board"]["items"]
        assert stored["text"] == TEXT
        assert (stored["width"], stored["align"], stored["bold"], stored["italic"], stored["size"]) == (150, "center", True, True, 24)

        png = open_export(page)
        png.get_by_label("Alcance").select_option("selection")
        png.get_by_label("Margem").select_option("0")
        png.get_by_label("Fundo").select_option("transparent")
        with page.expect_download() as raster:
            button(png, "Salvar PNG").click()
        png_data = "data:image/png;base64," + b64encode(raster.value.path().read_bytes()).decode()
        rasterized = pixels_by_row(page, png_data, [r["y"] - geometry["y"] for r in styled], 1)
        assert rasterized["w"] == ceil(geometry["width"])
        assert rasterized["h"] == ceil(geometry["height"])
        assert [n > 0 for n, _, _ in rasterized["rows"]] == [bool(r["text"].strip()) for r in styled]
        _, left, right = rasterized["rows"][-1]
        assert abs(left + right - rasterized["w"]) < 10
        scale = min(345 / geometry["width"], 155 / geometry["height"], 2)
        thumbnail = pixels_by_row(page, preview, [96 + (r["y"] - geometry["y"] - geometry["height"] / 2) * scale
                                                  for r in styled], scale)
        assert (thumbnail["w"], thumbnail["h"]) == (384, 192)
        assert [n > 0 for n, _, _ in thumbnail["rows"]] == [bool(r["text"].strip()) for r in styled]
        assert not errors, errors

    with browser.new_context(viewport={"width": 1160, "height": 800}) as context:
        page = context.new_page()
        open_file(page, url, str(path))
        button(page, "Selecionar").click()
        caption = page.locator('[data-kind="text"]')
        assert rows(caption) == styled
        expect(caption.locator("text")).to_have_attribute("font-weight", "700")
        caption.dblclick()
        expect(page.get_by_label("Texto no quadro")).to_have_value(TEXT)


def check_legacy_text_width(browser, url, fixture):
    with browser.new_context(viewport={"width": 1080, "height": 740}) as context:
        page = context.new_page()
        open_file(page, url, str(fixture))
        button(page, "Selecionar").click()
        caption = page.locator('[data-item="titulo"]')
        expect(caption.locator("tspan")).to_have_text("Tração e compressão · Δ")
        caption.click()
        expect(page.get_by_role("spinbutton", name="Largura da caixa de texto")).to_have_value("")
        expect(page.get_by_label("Tamanho do texto")).to_have_value(caption.locator("text").get_attribute("font-size"))
        caption.dblclick()
        field = page.get_by_label("Texto no quadro")
        expect(field).to_have_attribute("wrap", "off")
        expect(field).to_have_value("Tração e compressão · Δ")
