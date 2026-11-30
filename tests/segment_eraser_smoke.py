"""Borracha por trecho: gesto rápido, histórico e reabertura em dois níveis de zoom."""
import json
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import expect

def check_segment_eraser(browser,url,output):
    for zoom in (.5,2):
        with browser.new_context(viewport={"width":1280,"height":950}) as context:
            page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            page.goto(url);page.get_by_role('button',name='Abrir biblioteca',exact=True).click()
            inks=[dict(id=id,kind='ink',x=-150,y=y,width=4,color='#394ad0',marker=False,
                points=[dict(x=0,y=0,pressure=.2),dict(x=300,y=0,pressure=.8)],**({'locked':True} if id=='locked' else {}))
                for id,y in [('a',-40),('b',40),('locked',100)]]
            text=dict(id='text',kind='text',x=90,y=-100,text='Não apagar',size=24,color='#26334b')
            payload=BytesIO()
            with ZipFile(payload,'w') as z:
                z.writestr('board.json',json.dumps(dict(format='WhiteboardStruct',version=5,
                    board=dict(id='eraser',title='Borracha',created='2026-11-30T12:00:00Z',grid=False,items=[*inks,text],assets={}),
                    camera=dict(x=0,y=0,zoom=zoom))))
            page.get_by_label('Abrir arquivo de quadro').set_input_files(dict(name='borracha.wbs',mimeType='application/zip',buffer=payload.getvalue()))
            canvas=page.get_by_test_id('canvas')
            def screen(x,y):return canvas.evaluate('(svg,p)=>{let q=new DOMPoint(...p).matrixTransform(svg.querySelector(":scope > g").getScreenCTM());return [q.x,q.y]}',[x,y])
            page.get_by_role('button',name='Borracha',exact=True).click()
            page.get_by_label('Modo da borracha').select_option('segment')
            page.get_by_label('Diâmetro da borracha em unidades do quadro').select_option('8')
            page.mouse.click(*screen(0,-40))
            expect(canvas.locator('[data-kind=ink]')).to_have_count(4)
            page.get_by_role('button',name='Desfazer',exact=True).click()
            expect(canvas.locator('[data-kind=ink]')).to_have_count(3)
            # Chromium's CDP has no inverted-pen button; supplement only capture
            # for this synthetic ID. Real mouse paths above remain unmodified.
            page.evaluate('''() => {
                const capture=Element.prototype.setPointerCapture;
                Element.prototype.setPointerCapture=function(id){if(id!==9201)return capture.call(this,id)};
            }''')
            page.get_by_role('button',name='Caneta',exact=True).click()
            point=screen(0,40)
            for kind,buttons in [('pointerdown',32),('pointerup',0)]:
                canvas.dispatch_event(kind,dict(pointerId=9201,pointerType='pen',isPrimary=True,
                    clientX=point[0],clientY=point[1],button=5,buttons=buttons,pressure=.6))
            expect(canvas.locator('[data-kind=ink]')).to_have_count(4)
            expect(page.get_by_role('button',name='Caneta',exact=True)).to_have_attribute('aria-pressed','true')
            page.get_by_role('button',name='Desfazer',exact=True).click()
            page.get_by_role('button',name='Borracha',exact=True).click()
            page.mouse.move(*screen(-20,-100));page.mouse.down();page.mouse.move(*screen(20,80),steps=1);page.mouse.up()
            expect(canvas.locator('[data-kind=ink]')).to_have_count(5)
            expect(canvas.locator('[data-item=locked]')).to_have_count(1)
            expect(canvas.locator('[data-item=text]')).to_have_count(1)
            page.get_by_role('button',name='Desfazer',exact=True).click()
            expect(canvas.locator('[data-kind=ink]')).to_have_count(3)
            page.get_by_role('button',name='Refazer',exact=True).click()
            expect(canvas.locator('[data-kind=ink]')).to_have_count(5)
            page.get_by_role('button',name='Exportar',exact=True).click()
            with page.expect_download() as download:page.get_by_role('button',name='Exportar .wbs',exact=True).click()
            saved=output/f'borracha-{zoom}.wbs';download.value.save_as(saved)
            with ZipFile(saved) as z:items=json.loads(z.read('board.json'))['board']['items']
            assert len(set(i['id'] for i in items))==6
            assert next(i for i in items if i['id']=='locked')==inks[2]
            assert next(i for i in items if i['id']=='text')==text
            page.get_by_label('Abrir arquivo de quadro').set_input_files(str(saved))
            expect(canvas.locator('[data-kind=ink]')).to_have_count(5)
            assert not errors,errors
