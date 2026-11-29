import json
from zipfile import ZipFile

from playwright.sync_api import expect


def check_selection_clipboard(browser, url):
    ctx = browser.new_context(permissions=["clipboard-read", "clipboard-write"])
    try:
        def editor():
            page = ctx.new_page()
            page.goto(url)
            page.get_by_role("button", name="Abrir biblioteca").click()
            page.get_by_role("button", name="Novo quadro", exact=True).click()
            return page

        source = editor()
        source.get_by_role("button", name="Fluxograma", exact=True).click()
        source.mouse.click(400, 400)
        source.get_by_role("button", name="Selecionar", exact=True).click()
        source.mouse.click(400, 400)
        shapes = source.locator('[data-kind="shape"]')
        source.keyboard.press("Control+d")
        expect(shapes).to_have_count(2)
        source.keyboard.press("Control+z")
        expect(shapes).to_have_count(1)
        source.mouse.click(400, 400)
        source.keyboard.press("Control+c")
        source.wait_for_function("async () => (await navigator.clipboard.readText()).startsWith('WhiteboardStruct/selection-v1:')")
        dest = editor()
        dest.mouse.move(420, 370)
        dest.keyboard.press("Control+v")
        expect(dest.locator('[data-kind="shape"]')).to_have_count(1)
        field = dest.get_by_label("Título do quadro")
        field.fill("Texto da aula")
        field.press("Control+a")
        field.press("Control+c")
        dest.wait_for_function("async () => (await navigator.clipboard.readText()) === 'Texto da aula'")
        field.press("Enter")
        source.bring_to_front()
        source.evaluate("""() => Object.defineProperty(navigator.clipboard, 'writeText', {
          configurable: true, value: () => Promise.reject(new DOMException('Bloqueado', 'NotAllowedError'))
        })""")
        source.keyboard.press("Control+x")
        expect(source.get_by_text("O recorte foi bloqueado.", exact=False)).to_be_visible()
        expect(shapes).to_have_count(1)
        source.keyboard.press("Control+Alt+v")
        expect(shapes).to_have_count(2)
        source.evaluate("delete navigator.clipboard.writeText")
        source.keyboard.press("Control+x")
        expect(shapes).to_have_count(1)
        source.keyboard.press("Control+z")
        expect(shapes).to_have_count(2)

        # Ctrl+A copia os dois objetos como um grupo independente para a outra aula.
        source.keyboard.press("Control+a")
        source.keyboard.press("Control+g")
        group = shapes.first.get_attribute("data-group")
        assert group
        previous = source.evaluate("navigator.clipboard.readText()")
        source.keyboard.press("Control+c")
        source.wait_for_function("async previous => (await navigator.clipboard.readText()) !== previous", arg=previous)
        dest.bring_to_front()
        dest.get_by_test_id("canvas").press("Control+v")
        copies = dest.locator('[data-kind="shape"][data-group]')
        expect(copies).to_have_count(2)
        new_group = copies.first.get_attribute("data-group")
        assert new_group and new_group != group
        expect(copies.last).to_have_attribute("data-group", new_group)
    finally:
        ctx.close()


def check_multiselect_clipboard(browser, url, output):
    def button(page, name):
        return page.get_by_role("button", name=name, exact=True)

    def library(context):
        page = context.new_page()
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        return page

    def paste_external_image(page, x, y):
        page.evaluate("""async () => {
          const canvas = document.createElement('canvas');
          canvas.width = 48;
          canvas.height = 32;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#208267';
          ctx.fillRect(0, 0, 48, 32);
          const blob = await new Promise(resolve => canvas.toBlob(resolve));
          await navigator.clipboard.write([new ClipboardItem({'image/png': blob})]);
        }""")
        page.mouse.move(x, y)
        page.keyboard.press("Control+v")

    def ids(page, selector="[data-item]"):
        return set(page.locator(selector).evaluate_all("nodes => nodes.map(node => node.dataset.item)"))

    def check_image(image):
        image.locator("image").evaluate("""node => new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => img.naturalWidth === 48 && img.naturalHeight === 32
            ? resolve() : reject(new Error('Dimensões da imagem inesperadas'));
          img.onerror = () => reject(new Error('Imagem incorporada não abriu'));
          img.src = node.getAttribute('href');
        })""")

    with browser.new_context(viewport={"width": 1280, "height": 850}, accept_downloads=True,
                             permissions=["clipboard-read", "clipboard-write"]) as context:
        source = library(context)
        button(source, "Novo quadro").click()
        # A terceira forma fica fora da seleção por área.
        for kind, x, y in (("Processo", 325, 350), ("Decisão", 660, 350), ("Processo", 1010, 350)):
            button(source, "Fluxograma").click()
            button(source, kind).click()
            source.mouse.click(x, y)
        button(source, "Fluxograma").click()
        button(source, "Conectar").click()
        source.mouse.click(325, 350)
        source.mouse.click(660, 350)
        expect(source.locator('[data-kind="edge"]')).to_have_count(1)
        paste_external_image(source, 450, 535)
        expect(source.locator('[data-kind="image"]')).to_have_count(1)

        button(source, "Selecionar").click()
        source.mouse.move(208, 266)
        source.mouse.down()
        source.mouse.move(808, 655, steps=12)
        source.mouse.up()
        expect(source.locator("[data-selection-box]")).to_have_attribute("data-selection-box", "4")
        source.keyboard.press("Control+g")
        expect(source.locator("[data-group]")).to_have_count(3)
        group = source.locator('[data-kind="image"]').get_attribute("data-group")
        assert group
        source_ids = ids(source)
        source_edge = source.locator('[data-kind="edge"] path').first
        source_line = source_edge.get_attribute("d")
        source.keyboard.press("Control+c")
        source.wait_for_function(
            "async () => (await navigator.clipboard.readText()).startsWith('WhiteboardStruct/selection-v1:')")

        dest = library(context)
        button(dest, "Novo quadro").click()
        dest.mouse.move(540, 460)
        dest.keyboard.press("Control+v")
        expect(dest.locator("[data-selection-box]")).to_have_attribute("data-selection-box", "4")
        shapes = dest.locator('[data-kind="shape"]')
        edge = dest.locator('[data-kind="edge"]')
        image = dest.locator('[data-kind="image"]')
        expect(shapes).to_have_count(2)
        expect(edge).to_have_count(1)
        expect(image).to_have_count(1)
        check_image(image)
        copied_ids = ids(dest)
        assert not copied_ids & source_ids
        copied_group = image.get_attribute("data-group")
        assert copied_group and copied_group != group
        for shape in shapes.all():
            expect(shape).to_have_attribute("data-group", copied_group)

        # Clicar em só um membro volta a selecionar o grupo. A seta acompanha as formas.
        dest.keyboard.press("Escape")
        shapes.first.locator("rect").first.click()
        expect(dest.locator("[data-selection-box]")).to_have_attribute("data-selection-box", "3")
        line = edge.locator("path").first
        before = line.get_attribute("d")
        dest.keyboard.press("Shift+ArrowRight")
        assert line.get_attribute("d") != before
        assert source_edge.get_attribute("d") == source_line

        dest.keyboard.press("Control+d")
        expect(dest.locator("[data-item]")).to_have_count(8)
        expect(edge).to_have_count(2)
        new_group = dest.locator('[data-kind="image"]').last.get_attribute("data-group")
        assert new_group and new_group not in {group, copied_group}
        dest.keyboard.press("Control+z")
        expect(dest.locator("[data-item]")).to_have_count(4)
        assert ids(dest) == copied_ids

        with dest.expect_download() as download:
            button(dest, "Exportar").click()
            button(dest, "Exportar .wbs").click()
        package = output / "clipboard-entre-aulas.wbs"
        download.value.save_as(package)
        with ZipFile(package) as archive:
            board = json.loads(archive.read("board.json"))["board"]
            items = board["items"]
            assert {item["id"] for item in items} == copied_ids
            members = [item for item in items if item["kind"] != "edge"]
            assert {item["group"] for item in members} == {copied_group}
            connector = next(item for item in items if item["kind"] == "edge")
            assert {connector["from"], connector["to"]} == {i["id"] for i in members if i["kind"] == "shape"}
            asset = next(item["asset"] for item in members if item["kind"] == "image")
            assert archive.read(f"assets/{asset}.png").startswith(b"\x89PNG\r\n\x1a\n")
        with browser.new_context() as clean_context:
            reopened = library(clean_context)
            reopened.get_by_label("Abrir arquivo de quadro").set_input_files(package)
            expect(reopened.locator(f'[data-group="{copied_group}"]')).to_have_count(3)
            expect(reopened.locator('[data-kind="edge"]')).to_have_count(1)
            check_image(reopened.locator('[data-kind="image"]'))

        dest.bring_to_front()
        paste_external_image(dest, 1000, 500)
        expect(image).to_have_count(2)
        expect(dest.locator('[data-kind="image"]:not([data-group])')).to_have_count(1)
        expect(edge).to_have_count(1)

        source.bring_to_front()
        source.evaluate("""() => Object.defineProperty(navigator.clipboard, 'writeText', {
          configurable: true, value: () => Promise.reject(new DOMException('Bloqueado', 'NotAllowedError'))
        })""")
        source.keyboard.press("Control+x")
        expect(source.get_by_text("O recorte foi bloqueado.", exact=False)).to_be_visible()
        assert ids(source) == source_ids
        assert source_edge.get_attribute("d") == source_line
        expect(source.locator(f'[data-group="{group}"]')).to_have_count(3)
