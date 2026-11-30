"""Régua móvel, giro por teclado, linhas paralelas e retas com Shift."""
import json
import math
from zipfile import ZipFile
from playwright.sync_api import expect
from selection_smoke import open_selection_board

def check_ruler(browser,url,output):
    for zoom in (.5,2):
        with browser.new_context(viewport={"width":1280,"height":950}) as context:
            page=open_selection_board(context,url,zoom);errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
            canvas=page.get_by_test_id('canvas')
            def screen(x,y):return canvas.evaluate('(svg,p)=>{let q=new DOMPoint(...p).matrixTransform(svg.querySelector(":scope > g").getScreenCTM());return [q.x,q.y]}',[x,y])
            page.get_by_role('button',name='Régua',exact=True).click()
            expect(canvas.locator('[data-ruler]')).to_have_count(1)
            angle=page.get_by_label('Ângulo da régua em graus');angle.fill('30')
            mover=page.get_by_role('button',name='Mover régua',exact=True)
            box=mover.bounding_box();start=(box['x']+box['width']/2,box['y']+box['height']/2)
            original=canvas.locator('[data-ruler]').get_attribute('transform')
            end=(start[0]+30,start[1]+10)
            page.mouse.move(*start);page.mouse.down();page.mouse.move(*end,steps=5);page.mouse.up()
            expect(canvas.locator('[data-ruler]')).not_to_have_attribute('transform',original)
            page.mouse.down();page.mouse.move(*start,steps=5);page.mouse.up()
            expect(canvas.locator('[data-ruler]')).to_have_attribute('transform',original)
            mover.focus();page.keyboard.press('ArrowLeft');page.keyboard.press('ArrowRight')
            page.get_by_role('button',name='Girar régua',exact=True).focus();page.keyboard.press('ArrowRight')
            expect(angle).to_have_value('31');page.keyboard.press('ArrowLeft');expect(angle).to_have_value('30')
            page.get_by_role('button',name='Caneta',exact=True).click()
            # The edge starts at (-180,80), rotated 30 degrees. Both endpoints
            # receive perpendicular noise; only the projected ink is recorded.
            def world(t,noise=0):return (-180+t*math.cos(math.pi/6)-noise*.5,80+t*.5+noise*math.cos(math.pi/6))
            for a,b in [(50,130),(170,240)]:
                page.mouse.move(*screen(*world(a,2/zoom)));page.mouse.down()
                page.mouse.move(*screen(*world(b,12/zoom)),steps=8);page.mouse.up()
            cdp=context.new_cdp_session(page)
            for kind,t,force in [('mousePressed',15,.2),('mouseMoved',30,.6),('mouseMoved',45,.9),('mouseReleased',45,0)]:
                x,y=screen(*world(t,2/zoom))
                cdp.send('Input.dispatchMouseEvent',dict(type=kind,x=x,y=y,pointerType='pen',force=force,
                    button='none' if kind=='mouseMoved' else 'left',buttons=0 if kind=='mouseReleased' else 1,
                    clickCount=int(kind!='mouseMoved')))
            page.get_by_role('button',name='Recolher régua',exact=True).click()
            expect(canvas.locator('[data-ruler]')).to_have_count(0)
            page.keyboard.down('Shift');page.mouse.move(*screen(-140,-110));page.mouse.down()
            page.mouse.move(*screen(-40,-104),steps=5);page.mouse.up();page.keyboard.up('Shift')
            # Free pen stays free afterwards.
            page.mouse.move(*screen(-130,-30));page.mouse.down();page.mouse.move(*screen(-80,0),steps=6);page.mouse.up()
            expect(canvas.locator('[data-kind=ink]')).to_have_count(5)
            page.get_by_role('button',name='Exportar',exact=True).click()
            with page.expect_download() as download:page.get_by_role('button',name='Exportar .wbs',exact=True).click()
            saved=output/f'regua-{zoom}.wbs';download.value.save_as(saved)
            with ZipFile(saved) as z:board=json.loads(z.read('board.json'))['board']
            inks=[i for i in board['items'] if i['kind']=='ink']
            assert 'ruler' not in board
            for ink in inks[:3]:
                dx=ink['points'][-1]['x'];dy=ink['points'][-1]['y']
                assert abs(dy/dx-math.tan(math.pi/6))<1e-6
            assert any('pressure' in p for p in inks[2]['points'])
            assert abs(inks[3]['points'][-1]['y'])<1e-6
            assert len(inks[4]['points'])>2
            page.get_by_label('Abrir arquivo de quadro').set_input_files(str(saved))
            expect(canvas.locator('[data-kind=ink]')).to_have_count(5)
            assert not errors,errors
