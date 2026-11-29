"""Grupos e bloqueio no editor, com apontador e teclado."""
import re

from playwright.sync_api import expect


def button(page, name):
    return page.get_by_role("button", name=name, exact=True)


def center(locator):
    box = locator.bounding_box()
    assert box
    return box["x"] + box["width"] / 2, box["y"] + box["height"] / 2


def drag(page, start, end, steps=10):
    page.mouse.move(*start)
    page.mouse.down()
    page.mouse.move(*end, steps=steps)
    page.mouse.up()


def positions(locator):
    return [tuple(float(n) for n in re.findall(r"-?[\d.]+", t))
            for t in locator.evaluate_all("els => els.map(e => e.getAttribute('transform'))")]


def check_groups_and_locks(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 800}) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(6500)
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        button(page, "Novo quadro").click()
        title = page.get_by_label("Título do quadro")
        title.fill("Aula de treliças")
        title.press("Enter")

        shapes = page.locator('[data-kind="shape"]')
        edges = page.locator('[data-kind="edge"]')
        name = page.locator(".property-name")
        for point in ((250, 200), (480, 200), (250, 330), (1050, 650)):
            button(page, "Fluxograma").click()
            page.mouse.click(*point)
        expect(shapes).to_have_count(4)
        button(page, "Fluxograma").click()
        button(page, "Conectar").click()
        for point in ((250, 200), (480, 200), (250, 330), (1050, 650)):
            page.mouse.click(*point)
        expect(edges).to_have_count(2)

        # Shift+clique reúne três objetos. Ctrl+G cria o grupo.
        button(page, "Selecionar").click()
        page.mouse.click(250, 200)
        page.keyboard.down("Shift")
        page.mouse.click(480, 200)
        page.mouse.click(250, 330)
        page.keyboard.up("Shift")
        expect(name).to_have_text("3 objetos")
        page.keyboard.press("Control+g")
        expect(name).to_have_text("Grupo · 3 objetos")
        expect(page.locator('[data-kind="shape"][data-group]')).to_have_count(3)
        before = positions(shapes)
        outside = edges.nth(1).locator("path").last.get_attribute("d")

        # Um clique em qualquer membro seleciona o grupo. O arraste move os três e a seta acompanha.
        page.mouse.click(1150, 250)
        expect(name).to_have_count(0)
        drag(page, (250, 330), (310, 300))
        expect(name).to_have_text("Grupo · 3 objetos")
        moved = positions(shapes)
        assert [(x - a, y - b) for (x, y), (a, b) in zip(moved[:3], before[:3])] == [(60, -30)] * 3, moved
        assert moved[3] == before[3]
        assert edges.nth(1).locator("path").last.get_attribute("d") != outside
        page.keyboard.press("Control+z")
        assert positions(shapes) == before
        expect(page.locator('[data-kind="shape"][data-group]')).to_have_count(3)
        page.keyboard.press("Control+Shift+z")
        assert positions(shapes) == moved

        # Teclado: as setas movem o grupo inteiro em um passo de desfazer.
        page.mouse.click(*center(shapes.nth(2)))
        page.keyboard.press("Shift+ArrowRight")
        nudged = positions(shapes)
        assert [x - a for (x, _), (a, _) in zip(nudged[:3], moved[:3])] == [10] * 3
        button(page, "Desagrupar").click()
        expect(page.locator("[data-group]")).to_have_count(0)
        expect(name).to_have_text("3 objetos")
        assert positions(shapes) == nudged
        expect(edges).to_have_count(2)
        page.keyboard.press("Escape")

        # Uma imagem bloqueada permanece no lugar ao desenhar, apagar, excluir e arrastar.
        page.evaluate("""async () => {
          const canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 200;
          const ctx = canvas.getContext('2d'); ctx.fillStyle = '#f6d9a8'; ctx.fillRect(0, 0, 300, 200);
          const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
          const input = document.querySelector('input[aria-label="Arquivo de imagem"]');
          const files = new DataTransfer(); files.items.add(new File([blob], 'trelica.png', {type: 'image/png'}));
          input.files = files.files; input.dispatchEvent(new Event('change', {bubbles: true}));
        }""")
        image = page.locator('[data-kind="image"]')
        expect(image).to_have_count(1)
        page.keyboard.press("Control+Shift+l")
        expect(image).to_have_attribute("data-locked", "true")
        expect(page.locator("[data-lock-for]")).to_have_count(1)
        expect(button(page, "Desbloquear")).to_be_visible()
        expect(button(page, "Excluir objeto")).to_be_disabled()
        place = image.get_attribute("transform")
        x, y = center(image)
        drag(page, (x, y), (x + 70, y + 40))
        page.keyboard.press("Delete")
        page.keyboard.press("ArrowLeft")
        page.keyboard.press("Control+x")
        expect(page.get_by_text("Objetos bloqueados não podem ser recortados", exact=False)).to_be_visible()
        expect(image).to_have_count(1)
        expect(image).to_have_attribute("transform", place)
        x, y = center(image)
        button(page, "Caneta").click()
        drag(page, (x - 80, y), (x + 80, y))
        ink = page.locator('[data-kind="ink"]')
        expect(ink).to_have_count(1)
        button(page, "Borracha").click()
        drag(page, (x - 120, y - 60), (x - 120, y + 60), steps=40)
        expect(page.get_by_text("A borracha não o apaga", exact=False)).to_be_visible()
        drag(page, (x, y - 60), (x, y + 60), steps=40)
        expect(ink).to_have_count(0)
        expect(image).to_have_count(1)
        expect(image).to_have_attribute("transform", place)

        # A duplicata leva o bloqueio. Desfazer remove somente a cópia.
        button(page, "Selecionar").click()
        page.locator("[data-lock-for]").click()
        button(page, "Duplicar").click()
        expect(image).to_have_count(2)
        expect(page.locator('[data-kind="image"][data-locked="true"]')).to_have_count(2)
        page.keyboard.press("Control+z")
        expect(image).to_have_count(1)

        # Depois de salvar e reabrir, o cadeado identifica a imagem, que pode ser desbloqueada e movida.
        page.keyboard.press("Control+s")
        expect(page.get_by_text("Salvo na pasta", exact=True)).to_be_visible()
        button(page, "Voltar para Meus quadros").click()
        page.reload()
        button(page, "Abrir biblioteca").click()
        page.locator(".board-card").filter(has_text="Aula de treliças").click()
        expect(image).to_have_attribute("data-locked", "true")
        expect(page.locator("[data-lock-for]")).to_have_count(1)
        expect(shapes).to_have_count(4)
        expect(edges).to_have_count(2)
        button(page, "Selecionar").click()
        page.locator("[data-lock-for]").click()
        expect(page.locator(".lock-state")).to_have_text("Bloqueado")
        button(page, "Desbloquear").click()
        expect(page.locator("[data-lock-for]")).to_have_count(0)
        expect(image).not_to_have_attribute("data-locked", "true")
        x, y = center(image)
        drag(page, (x, y), (x - 50, y + 30))
        expect(image).not_to_have_attribute("transform", place)
        assert not errors, errors


def check_locked_map(browser, url):
    with browser.new_context(viewport={"width": 1280, "height": 850}) as ctx:
        page = ctx.new_page()
        page.goto(url)
        button(page, "Abrir biblioteca").click()
        button(page, "Novo quadro").click()
        canvas = page.get_by_test_id("canvas")
        button(page, "Mapa mental").click()
        canvas.click(position={"x": 470, "y": 340})
        field = page.get_by_role("textbox", name="Nome do tópico")
        field.fill("Solo")
        field.press("Enter")
        button(page, "Adicionar ramo").click()
        field.fill("Ensaios")
        field.press("Enter")
        root = page.get_by_role("treeitem", name="Solo", exact=True)
        root.click()
        page.keyboard.press("Control+Shift+l")
        root.press("Space")
        expect(root).to_have_attribute("aria-expanded", "true")
        button(page, "Recolher Solo").click()
        expect(root).to_have_attribute("aria-expanded", "true")
        button(page, "Desbloquear").click()
        button(page, "Recolher Solo").click()
        expect(root).to_have_attribute("aria-expanded", "false")
