"""Exportação em PNG, inspeção de pixels e colagem em outro documento."""
from io import BytesIO
import json
import re
from struct import pack
from zipfile import ZipFile
from zlib import compress, crc32

from playwright.sync_api import expect


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def scene_file(photo_x=250):
    def png_chunk(tag, data):
        return pack(">I", len(data)) + tag + data + pack(">I", crc32(tag + data))

    png = (b"\x89PNG\r\n\x1a\n" + png_chunk(b"IHDR", pack(">2I5B", 1, 1, 8, 6, 0, 0, 0))
           + png_chunk(b"IDAT", compress(bytes([0, 32, 130, 103, 255]))) + png_chunk(b"IEND", b""))
    items = [
        dict(id="tinta", kind="ink", x=-220, y=-100, width=20, color="#ff0000", marker=False,
             points=[dict(x=0, y=0), dict(x=80, y=0)]),
        dict(id="texto", kind="text", x=-208, y=-70, text="Seção\na² + b²", size=26, color="#26334b"),
        dict(id="a", kind="shape", shape="process", x=-90, y=-80, w=80, h=50, label="Entrada", color="#394ad0"),
        dict(id="b", kind="shape", shape="terminal", x=45, y=-80, w=110, h=50, label="Saída", color="#394ad0"),
        dict(id="seta", kind="edge", **{"from": "a", "to": "b"}, color="#394ad0"),
        dict(id="foto", kind="image", x=photo_x, y=40, w=48, h=32, alt="Foto do ensaio", asset="foto"),
        dict(id="mapa", kind="mind-map", x=20, y=20, rootId="solo",
             topics=[dict(id="solo", parentId=None, label="Solos"),
                     dict(id="ramo", parentId="solo", label="Areia", side="right")]),
    ]
    data = dict(format="WhiteboardStruct", version=2, camera=dict(x=-40, y=-30, zoom=1),
                board=dict(id="png-teste", created="2026-01-01T00:00:00Z", title="Aula de fundações",
                           grid=True, items=items, assets={"foto": "image/png"}))
    output = BytesIO()
    with ZipFile(output, "w") as archive:
        archive.writestr("board.json", json.dumps(data))
        archive.writestr("assets/foto.png", png)
    return dict(name="aula-png.wbs", mimeType="application/zip", buffer=output.getvalue())


def check_png_export(browser, url, output):
    with browser.new_context(viewport={"width": 1280, "height": 850},
                             permissions=["clipboard-read", "clipboard-write"], accept_downloads=True) as ctx:
        def open_scene(photo_x=250):
            page = ctx.new_page()
            page.set_default_timeout(7000)
            page.goto(url)
            button(page, "Abrir biblioteca").click()
            page.get_by_label("Abrir arquivo de quadro").set_input_files(scene_file(photo_x))
            expect(page.locator('[data-item="tinta"]')).to_have_count(1)
            return page

        page = open_scene()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        button(page, "Selecionar").click()
        ink_center = """el => {
            const p = new DOMPoint(40, 0).matrixTransform(el.getScreenCTM());
            return [p.x, p.y];
        }"""
        x, y = page.locator('[data-item="tinta"]').evaluate(ink_center)
        page.mouse.click(x, y)
        for _ in range(2):
            page.keyboard.down("Space")
            page.mouse.move(950, 350)
            page.mouse.down()
            page.mouse.move(200, 350, steps=10)
            page.mouse.up()
            page.keyboard.up("Space")
        assert page.locator('[data-item="tinta"]').evaluate(ink_center)[0] < 0
        expect(page.locator('[data-selection-box="1"]')).to_have_count(1)

        def open_export(page):
            button(page, "Exportar").click()
            dialog = page.get_by_role("dialog", name="Exportar quadro")
            dialog.get_by_label("Formato").select_option("png")
            return dialog

        dialog = open_export(page)
        dialog.get_by_label("Alcance").select_option("selection")
        dialog.get_by_label("Margem").select_option("0")
        dialog.get_by_label("Fundo").select_option("transparent")
        expect(dialog.get_by_text("100 × 20 px", exact=True)).to_be_visible()
        button(page, "Copiar como imagem").click()
        expect(dialog.get_by_text("Imagem copiada.", exact=False)).to_be_visible()

        receiver = ctx.new_page()
        receiver.goto(url)
        receiver.set_content('<textarea aria-label="Receber imagem"></textarea><input type="file" aria-label="Arquivo PNG">')
        receiver.evaluate("""() => {
          window.received = new Promise(resolve => {
            document.querySelector('textarea').addEventListener('paste', e => {
              e.preventDefault();
              resolve(e.clipboardData.files[0]);
            }, { once: true });
          });
          window.inspectPng = async (file, points) => {
            const image = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            canvas.width = image.width; canvas.height = image.height;
            const c = canvas.getContext('2d', { willReadFrequently: true });
            c.drawImage(image, 0, 0);
            const pixels = points.map(([x,y]) => Array.from(c.getImageData(x, y, 1, 1).data));
            const data = c.getImageData(0, 0, image.width, image.height).data;
            const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)));
            return { width: image.width, height: image.height, pixels, hash };
          };
        }""")
        receiver.get_by_label("Receber imagem").press("Control+v")
        points = [[0, 0], [50, 10], [99, 19]]
        pasted = receiver.evaluate("async points => inspectPng(await received, points)", points)
        assert (pasted["width"], pasted["height"]) == (100, 20)
        assert pasted["pixels"] == [[0, 0, 0, 0], [255, 0, 0, 255], [0, 0, 0, 0]]

        page.bring_to_front()
        page.evaluate("""() => Object.defineProperty(navigator.clipboard, 'write', {
          configurable: true, value: () => Promise.reject(new DOMException('Recusado', 'NotAllowedError'))
        })""")
        button(page, "Copiar como imagem").click()
        expect(dialog.get_by_text("Área de transferência indisponível.", exact=False)).to_be_visible()
        with page.expect_download() as download:
            button(page, "Salvar PNG").click()
        selected = output / download.value.suggested_filename
        assert selected.name.endswith(" - seleção.png")
        download.value.save_as(selected)
        receiver.get_by_label("Arquivo PNG").set_input_files(str(selected))
        saved = receiver.evaluate("points => inspectPng(document.querySelector('input').files[0], points)", points)
        assert saved == pasted

        page.bring_to_front()
        page.keyboard.press("Control+Shift+s")
        expect(dialog).to_be_visible()
        dialog.get_by_label("Formato").select_option("png")
        dialog.get_by_label("Escala").select_option("2")
        expect(dialog.get_by_text(re.compile(r"1[.\s]?120 × 428 px"))).to_be_visible()
        with page.expect_download() as download:
            button(page, "Salvar PNG").click()
        whole = output / download.value.suggested_filename
        download.value.save_as(whole)
        receiver.get_by_label("Arquivo PNG").set_input_files(str(whole))
        # Points in the margin, grid, thick stroke, connector, photo, and map root.
        bitmap = receiver.evaluate(
            "points => inspectPng(document.querySelector('input').files[0], points)",
            [[0, 0], [15, 15], [52, 52], [522, 142], [1012, 352], [531, 253]],
        )
        assert (bitmap["width"], bitmap["height"]) == (1120, 428)
        assert bitmap["pixels"][0] == [254, 254, 253, 255]
        assert bitmap["pixels"][1][0] < 248 and bitmap["pixels"][1][3] == 255
        assert bitmap["pixels"][2] == [255, 0, 0, 255]
        assert bitmap["pixels"][3] == [57, 74, 208, 255]
        assert bitmap["pixels"][4] == [32, 130, 103, 255]
        assert bitmap["pixels"][5] == [57, 74, 208, 255]
        assert receiver.evaluate("""async () => {
          const image = await createImageBitmap(document.querySelector('input').files[0]);
          const c = document.createElement('canvas').getContext('2d');
          c.drawImage(image, -66, -100);
          const d = c.getImageData(0, 0, 204, 120).data;
          return d.some((r, i) => i % 4 === 0 && r === 38 && d[i+1] === 51 && d[i+2] === 75);
        }"""), "O título com acento deve aparecer no PNG"
        page.bring_to_front()
        open_export(page)
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        expect(page.get_by_label("Título do quadro")).to_have_value("Aula de fundações")
        expect(page.locator('[data-selection-box="1"]')).to_have_count(1)
        assert not errors, errors

        large = open_scene(20_000)
        large.set_viewport_size({"width": 390, "height": 844})
        limit = open_export(large)
        limit.get_by_label("Escala").select_option("2")
        expect(limit.get_by_text("excede o limite de imagem.", exact=False)).to_be_visible()
        expect(button(large, "Salvar PNG")).to_be_disabled()
        limit.get_by_role("button", name=re.compile("Usar escala reduzida")).click()
        expect(button(large, "Salvar PNG")).to_be_enabled()
        expect(limit.locator(".export-dimensions")).to_contain_text("escala reduzida")
        assert limit.evaluate("d => d.scrollWidth <= d.clientWidth")
        button(large, "Cancelar").click()
        expect(limit).to_have_count(0)
