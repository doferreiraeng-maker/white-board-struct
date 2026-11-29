"""Roteiro, projeção, exploração livre e restauração do editor."""
from io import BytesIO
import json
from zipfile import ZipFile

from playwright.sync_api import expect

from scenes_smoke import button, lesson_file, open_file


SCENES = [
    dict(id="enunciado", title="Enunciado", rect=dict(x=-965, y=-210, w=250, h=400)),
    dict(id="resolucao", title="Resolução", rect=dict(x=-180, y=-185, w=400, h=365)),
    dict(id="revisao", title="Revisão", rect=dict(x=625, y=-115, w=500, h=240)),
]


def presentation_file():
    with ZipFile(BytesIO(lesson_file()["buffer"])) as archive:
        manifest = json.loads(archive.read("board.json"))
    manifest["version"] = 3
    manifest["board"]["scenes"] = SCENES
    buffer = BytesIO()
    with ZipFile(buffer, "w") as archive:
        archive.writestr("board.json", json.dumps(manifest))
    return dict(name="roteiro.wbs", mimeType="application/zip", buffer=buffer.getvalue()), manifest


def expect_fit(page, rect):
    page.wait_for_function("""r => {
      const svg = document.querySelector('[data-testid=canvas]');
      const area = svg.getBoundingClientRect();
      const m = svg.querySelector(':scope > g').getScreenCTM();
      const a = new DOMPoint(r.x, r.y).matrixTransform(m);
      const b = new DOMPoint(r.x+r.w, r.y+r.h).matrixTransform(m);
      const zoom = Math.min(12, (area.width-40)/r.w, (area.height-40)/r.h);
      return Math.abs(m.a-zoom) < 0.001 && Math.abs(a.x+b.x-area.left-area.right) < 1 &&
        Math.abs(a.y+b.y-area.top-area.bottom) < 1 && a.x >= area.left && a.y >= area.top &&
        b.x <= area.right && b.y <= area.bottom;
    }""", arg=rect)


def check_scene_presentation(browser, url, output):
    file, fixture = presentation_file()
    with browser.new_context(viewport={"width": 1280, "height": 720}, accept_downloads=True) as context:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.emulate_media(reduced_motion="reduce")
        # Exercise specific projection sizes even when a browser denies true fullscreen.
        page.add_init_script("Element.prototype.requestFullscreen = () => Promise.reject(new Error('sem tela cheia'));")
        open_file(page, url, file)
        canvas = page.get_by_test_id("canvas")
        world = canvas.locator(":scope > g")
        panel = page.get_by_role("region", name="Cenas do quadro")
        bar = page.get_by_role("region", name="Apresentação por cenas")
        index = bar.get_by_label("Índice de cenas")

        button(page, "Selecionar").click()
        canvas.locator('[data-item="a"]').click()
        canvas.locator('[data-item="shared"]').click(modifiers=["Shift"])
        selected = canvas.locator('[data-selection-box="2"]')
        expect(selected).to_have_count(1)
        button(page, "Cenas").click()
        button(panel, "Subir cena Revisão").click()
        expect(panel.locator(".scene-title")).to_have_text(["Enunciado", "Revisão", "Resolução"])
        button(panel, "Fechar cenas").click()
        editor_camera = world.get_attribute("transform")

        button(page, "Apresentar").click()
        expect(index).to_have_value("enunciado")
        expect(selected).to_have_count(0)
        expect(button(bar, "Cena anterior")).to_be_disabled()
        expect(index.locator("option")).to_have_text(["1. Enunciado", "2. Revisão", "3. Resolução"])
        expect_fit(page, SCENES[0]["rect"])
        canvas.press("PageUp")
        expect(index).to_have_value("enunciado")
        canvas.press("PageDown")
        expect(index).to_have_value("revisao")
        expect_fit(page, SCENES[2]["rect"])
        assert world.evaluate("g => g.getAnimations({ subtree: true }).length") == 0
        projected = world.get_attribute("transform")
        page.set_viewport_size({"width": 1024, "height": 768})
        expect(world).not_to_have_attribute("transform", projected)
        expect_fit(page, SCENES[2]["rect"])

        canvas.press("ArrowRight")
        expect(index).to_have_value("resolucao")
        expect(button(bar, "Próxima cena")).to_be_disabled()
        canvas.press("PageDown")
        expect(index).to_have_value("resolucao")
        button(bar, "Cena anterior").click()
        expect(index).to_have_value("revisao")
        canvas.press("Home")
        expect(index).to_have_value("enunciado")
        index.select_option("resolucao")
        expect(index).to_have_value("resolucao")
        expect(canvas).to_be_focused()
        expect(bar.locator(".presentation-count")).to_have_text("3 / 3")
        expect_fit(page, SCENES[1]["rect"])
        fitted = world.get_attribute("transform")
        page.mouse.move(350, 260)
        page.mouse.down()
        page.mouse.move(480, 320, steps=8)
        page.mouse.up()
        expect(bar.locator(".presentation-exploring")).to_have_text("Exploração livre")
        expect(world).not_to_have_attribute("transform", fitted)
        expect(index).to_have_value("resolucao")
        canvas.press("PageDown")
        expect(bar.locator(".presentation-exploring")).to_have_count(1)
        canvas.press("0")
        expect(world).to_have_attribute("transform", fitted)
        button(bar, "Aumentar zoom").click()
        expect(bar.locator(".presentation-exploring")).to_have_count(1)
        button(bar, "Voltar à cena atual").click()
        expect_fit(page, SCENES[1]["rect"])
        for shortcut in ("Delete", "Backspace", "Control+x", "Control+z", "Control+s"):
            canvas.press(shortcut)
        expect(canvas.locator("[data-item]")).to_have_count(4)

        page.set_viewport_size({"width": 390, "height": 844})
        expect_fit(page, SCENES[1]["rect"])
        assert bar.evaluate("el => el.scrollWidth <= el.clientWidth")
        page.set_viewport_size({"width": 1280, "height": 720})
        canvas.press("Escape")
        expect(bar).to_have_count(0)
        expect(world).to_have_attribute("transform", editor_camera)
        expect(selected).to_have_count(1)
        button(page, "Cenas").click()
        located = button(panel, "Ir para cena Revisão")
        located.click()
        button(page, "Apresentar").click()
        expect(index).to_have_value("revisao")
        button(bar, "Sair da apresentação").click()
        button(page, "Cenas").click()
        expect(located).to_have_attribute("aria-current", "location")
        button(panel, "Apresentar a partir de Resolução").click()
        expect(index).to_have_value("resolucao")
        button(bar, "Sair da apresentação").click()
        expect(located).to_have_attribute("aria-current", "location")
        button(panel, "Fechar cenas").click()

        button(page, "Exportar").click()
        dialog = page.get_by_role("dialog", name="Exportar quadro")
        with page.expect_download() as download:
            button(dialog, "Exportar .wbs").click()
        saved = output / "aula-depois-da-apresentacao.wbs"
        download.value.save_as(saved)
        with ZipFile(saved) as archive:
            board = json.loads(archive.read("board.json"))["board"]
        assert board["items"] == fixture["board"]["items"]
        assert board["scenes"] == [SCENES[i] for i in (0, 2, 1)]
        assert not errors, errors


def check_free_presentation(browser, url):
    with browser.new_context(viewport={"width": 1040, "height": 720}) as context:
        page = context.new_page()
        open_file(page, url, lesson_file())
        canvas = page.get_by_test_id("canvas")
        world = canvas.locator(":scope > g")
        original = world.get_attribute("transform")
        button(page, "Selecionar").click()
        canvas.locator('[data-item="a"]').click()
        button(page, "Apresentar").click()
        expect(button(page, "Sair da apresentação")).to_be_visible()
        expect(page.get_by_role("region", name="Apresentação por cenas")).to_have_count(0)
        native = page.evaluate("document.fullscreenEnabled")
        if native:
            page.wait_for_function("document.fullscreenElement === document.documentElement")
        canvas.press("0")
        expect(world).not_to_have_attribute("transform", original)
        if native:
            page.evaluate("document.exitFullscreen()")
        else:
            canvas.press("Escape")
        expect(button(page, "Apresentar")).to_be_visible()
        expect(world).to_have_attribute("transform", original)
        expect(canvas.locator('[data-selection-box="1"]')).to_have_count(1)
