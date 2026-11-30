"""Fundos: prévia sem alterar o quadro, histórico, portabilidade e grade lógica."""
import json
from zipfile import ZipFile
from playwright.sync_api import expect
from selection_smoke import open_selection_board
from png_smoke import open_export

def check_background(browser, url, output):
    with browser.new_context(viewport={"width":1280,"height":950}) as context:
        page=open_selection_board(context,url,.5)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        pattern=page.locator('svg.board-svg [data-background]')
        if pattern.count()==0:
            pattern=page.locator('[data-background]').first
        expect(pattern).to_have_attribute('data-background','plain')
        def open_dialog():
            page.get_by_role('button',name='Fundo do quadro',exact=True).click()
            return page.get_by_role('dialog',name='Fundo do quadro')
        dialog=open_dialog()
        dialog.get_by_label('Estilo do fundo').select_option('ruled')
        expect(dialog.get_by_role('img',name='Amostra do fundo')).to_be_visible()
        expect(pattern).to_have_attribute('data-background','plain')
        dialog.get_by_role('button',name='Cancelar',exact=True).click()
        expect(pattern).to_have_attribute('data-background','plain')
        for style in ['ruled','dotted','squared','plain']:
            dialog=open_dialog()
            dialog.get_by_label('Estilo do fundo').select_option(style)
            dialog.get_by_label('Cor da superfície').fill('#dce8ee')
            dialog.get_by_label('Passo em unidades do quadro').fill('37.5')
            dialog.get_by_role('button',name='Aplicar fundo').click()
            expect(pattern).to_have_attribute('data-background',style)
            expect(pattern.locator('rect').first).to_have_attribute('fill','#dce8ee')
        page.keyboard.press('Control+z')
        expect(pattern).to_have_attribute('data-background','squared')
        page.keyboard.press('Control+y')
        expect(pattern).to_have_attribute('data-background','plain')
        page.get_by_role('button',name='Encaixe desligado').click()
        page.get_by_role('button',name='Exportar',exact=True).click()
        with page.expect_download() as download:
            page.get_by_role('button',name='Exportar .wbs',exact=True).click()
        saved=output/'fundo-portatil.wbs';download.value.save_as(saved)
        with ZipFile(saved) as z:
            manifest=json.loads(z.read('board.json'))
            preview=json.loads(z.read('card.json'))['preview']
        pixel=page.evaluate('''async src => {
            const img=await createImageBitmap(await (await fetch(src)).blob());
            const canvas=document.createElement('canvas');canvas.width=img.width;canvas.height=img.height;
            const ctx=canvas.getContext('2d');ctx.drawImage(img,0,0);
            return Array.from(ctx.getImageData(0,0,1,1).data);
        }''',preview)
        assert all(abs(a-b)<=3 for a,b in zip(pixel,[220,232,238,255])),pixel
        export=open_export(page)
        export.get_by_label('Fundo').select_option('board')
        with page.expect_download() as download:
            export.get_by_role('button',name='Salvar PNG',exact=True).click()
        png=output/'fundo-cor.png';download.value.save_as(png)
        pixel=page.evaluate('''async bytes => {
            const img=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:'image/png'}));
            const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
            const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return Array.from(ctx.getImageData(0,0,1,1).data);
        }''',list(png.read_bytes()))
        assert pixel==[220,232,238,255],pixel
        assert manifest['version']==7
        assert manifest['board']['background']==dict(style='plain',color='#dce8ee',step=37.5)
        assert manifest['board']['snap'] is True
        other=browser.new_context(viewport={"width":1280,"height":950})
        reopened=other.new_page();reopened.goto(url)
        reopened.get_by_role('button',name='Abrir biblioteca',exact=True).click()
        reopened.get_by_label('Abrir arquivo de quadro').set_input_files(str(saved))
        expect(reopened.get_by_role('button',name='Encaixe ligado')).to_be_visible()
        expect(reopened.locator('[data-background]').first.locator('rect').first).to_have_attribute('fill','#dce8ee')
        reopened.get_by_role('button',name='Fundo do quadro',exact=True).click()
        d=reopened.get_by_role('dialog',name='Fundo do quadro')
        expect(d.get_by_label('Passo em unidades do quadro')).to_have_value('37.5')
        d.get_by_label('Estilo do fundo').select_option('squared')
        d.get_by_role('button',name='Aplicar fundo').click()
        origin=reopened.locator('#board-background').evaluate('(p)=>[p.getAttribute("x"),p.getAttribute("y"),p.getAttribute("width")]')
        svg=reopened.get_by_test_id('canvas')
        box=svg.bounding_box();start=(box['x']+30,box['y']+30)
        reopened.mouse.move(*start);reopened.mouse.down(button='middle');reopened.mouse.move(start[0]+73,start[1]+89,steps=8);reopened.mouse.up(button='middle')
        reopened.mouse.down(button='middle');reopened.mouse.move(*start,steps=8);reopened.mouse.up(button='middle')
        assert reopened.locator('#board-background').evaluate('(p)=>[p.getAttribute("x"),p.getAttribute("y"),p.getAttribute("width")]')==origin
        reopened.screenshot(path=str(output/'fundos-quadro.png'))
        other.close()
        assert not errors,errors
