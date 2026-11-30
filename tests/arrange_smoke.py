"""Arranjo em uma transação, guias temporárias e suspensão por Alt."""
import json
from io import BytesIO
from zipfile import ZipFile
from playwright.sync_api import expect

def check_arrangement(browser, url):
    for zoom in (.5, 2):
        with browser.new_context(viewport={"width":1280,"height":950}) as context:
            page=context.new_page()
            errors=[]
            page.on('pageerror',lambda e: errors.append(str(e)))
            page.goto(url)
            page.get_by_role('button',name='Abrir biblioteca',exact=True).click()
            items=[dict(id=id,kind='shape',shape='process',label=id,color='#394ad0',x=x,y=y,w=w,h=60)
                for id,x,y,w in [('a',-200,-100,40),('b',-80,20,80),('c',120,100,60)]]
            data=BytesIO()
            with ZipFile(data,'w') as archive:
                archive.writestr('board.json',json.dumps(dict(format='WhiteboardStruct',version=1,
                    board=dict(id='arrange',title='Arranjo',created='2026-11-30T12:00:00Z',grid=False,items=items,assets={}),
                    camera=dict(x=0,y=0,zoom=zoom))))
            page.get_by_label('Abrir arquivo de quadro').set_input_files(dict(name='arrange.wbs',mimeType='application/zip',buffer=data.getvalue()))
            expect(page.locator('[data-kind=shape]')).to_have_count(3)
            page.get_by_role('button',name='Selecionar',exact=True).click()
            page.locator('[data-item=a]').click()
            page.keyboard.press('Control+a')
            page.get_by_label('Alinhar e distribuir').select_option('spaceX')
            def position(id):
                return page.locator(f'[data-item={id}]').evaluate('(el)=>{let m=el.transform.baseVal.consolidate().matrix;return [m.e,m.f]}')
            # The middle box now has equal 100-unit gaps.
            assert position('b')[0] == -60,position('b')
            page.keyboard.press('Control+z')
            assert position('b')[0] == -80
            page.keyboard.press('Escape')
            page.get_by_role('button',name='Encaixe desligado').click()
            def screen(x,y):
                return page.locator('[data-item=a]').evaluate('(el,p)=>{let q=new DOMPoint(...p).matrixTransform(el.parentNode.getScreenCTM());return [q.x,q.y]}',[x,y])
            start=screen(-180,-70)
            end=screen(-180+320-2/zoom,-70)
            page.mouse.move(*start);page.mouse.down();page.mouse.move(*end,steps=8)
            assert page.locator('[data-snap-guides] line').count()>0
            page.mouse.up()
            expect(page.locator('[data-snap-guides] line')).to_have_count(0)
            page.keyboard.press('Control+z')
            page.keyboard.down('Alt')
            page.mouse.move(*start);page.mouse.down();page.mouse.move(*end,steps=8)
            expect(page.locator('[data-snap-guides] line')).to_have_count(0)
            page.mouse.up();page.keyboard.up('Alt')
            assert abs(position('a')[0]-(-200+320-2/zoom))<.01
            assert not errors,errors
