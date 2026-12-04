"""Проверка редактора через Chromium. Аргументы: адрес страницы или путь к HTML."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

def check(browser, address):
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    errors = []
    notices = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    def dialog(d):
        notices.append(d.message)
        d.accept("2") if d.type == "prompt" else d.accept()
    page.on("dialog", dialog)
    page.goto(address if "://" in address else Path(address).resolve().as_uri())
    page.locator("#layout details").evaluate_all("ds=>ds.forEach(d=>d.open=true)")
    click = lambda name: page.locator("#" + name).click()
    def state():
        return page.evaluate("({a,scale})")
    def pos(x, y):
        return page.evaluate("([x,y])=>{let p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [p.x,p.y]}", [x,y])
    def move(x,y,u,v):
        page.mouse.move(*pos(x,y))
        page.mouse.down()
        page.mouse.move(*pos(u,v), steps=3)
        page.mouse.up()
    for i, size in enumerate([(1000,600),(1200,600),(2000,600),(1250,600),(1000,400),(2700,1100)]):
        page.select_option("#type", index=i)
        click("add")
        obj = state()["a"][-1]
        assert (obj["w"],obj["d"]) == size and obj["n"] == (3 if i==5 else 15)
    assert "МХ: 78" in page.inner_text("#stats") and "Новые: 1/84" in page.inner_text("#stats")
    click("clear")
    page.select_option("#type", index=0)
    click("add")
    move(850,400,900,450)
    assert abs(state()["a"][0]["x"]-900)<2
    click("rot")
    assert state()["a"][0]["r"]==90
    click("copy")
    assert len(state()["a"])==2
    click("del")
    click("undo")
    assert len(state()["a"])==2
    click("clear")
    click("add")
    page.fill("#name","Тест")
    page.fill("#edit-w" if page.locator("#edit-w").count() else "#w","1500")
    click("apply")
    assert state()["a"][0]["name"]=="Тест" and state()["a"][0]["w"]==1500
    click("obs")
    assert "МХ: 15" in page.inner_text("#stats") and "Предупреждения: 2" in page.inner_text("#stats")
    move(850,400,850,425)
    assert "Предупреждения: 1" in page.inner_text("#stats")
    move(850,425,1000,450)
    assert "Предупреждения: 0" in page.inner_text("#stats")
    click("grid")
    assert not page.locator("#gr").is_visible()
    original=page.get_attribute("#svg","viewBox")
    move(1100,400,1120,440)
    shifted=page.get_attribute("#svg","viewBox")
    assert shifted!=original
    page.mouse.wheel(0,-100)
    page.wait_for_function("v=>svg.getAttribute('viewBox')!==v",arg=shifted)
    click("reset")
    assert page.get_attribute("#svg","viewBox")==original
    page.fill("#scale","32")
    page.locator("#scale").press("Tab")
    assert state()["scale"]==32
    click("cal")
    page.mouse.click(*pos(900,500))
    page.mouse.click(*pos(1000,500))
    assert abs(state()["scale"]-50)<1
    snapshot=state()
    with page.expect_download() as downloaded:
        click("save")
    path=downloaded.value.path()
    saved=json.loads(path.read_text())
    assert saved["version"]==2 and all(saved[k]==v for k,v in snapshot.items())
    click("clear")
    page.set_input_files("#file",path)
    page.wait_for_function("a.length===2")
    assert state()==snapshot
    page.set_input_files("#file",{"name":"ошибка.json","mimeType":"application/json","buffer":b"{"})
    page.wait_for_function("document.querySelector('#file').value===''")
    assert state()==snapshot and "Некорректный файл проекта" in notices
    if page.locator("#edit-w").count():
        click("cal")
        for _ in range(2):
            page.mouse.click(*pos(1100,500))
        assert state()==snapshot
        page.fill("#scale","-1")
        page.locator("#scale").press("Tab")
        assert float(page.input_value("#scale"))==snapshot["scale"]
        def upload(data):
            page.set_input_files("#file",{"name":"план.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
            page.wait_for_function("document.querySelector('#file').value===''")
        rack=snapshot["a"][0]
        for bad in [dict(snapshot,version=2),dict(snapshot,scale="24"),dict(snapshot,a=[rack,rack]),
                    dict(snapshot,a=[dict(rack,n=-1)]),dict(snapshot,a=[dict(rack,r=45)])]:
            count=len(notices)
            upload(bad)
            assert len(notices)==count+1 and state()==snapshot
        pair=[dict(rack,id="1",w=1000,d=600,x=850,y=400,r=0),
              dict(rack,id="2",w=1000,d=600,x=850,y=385.6,r=180)]
        upload(dict(version=1,scale=24,a=pair))
        assert "Предупреждения: 0" in page.inner_text("#stats")
        page.mouse.click(*pos(850,400))
        click("undo")
        assert state()==snapshot
        many=[dict(rack,id=str(i),new=True) for i in range(85)]
        upload(dict(version=1,scale=24,a=many))
        assert "85/84" in page.inner_text("#stats") and "превышен запас" in page.inner_text("#stats")
    assert not errors,errors
    page.close()
    print("Пройдено",address)

with sync_playwright() as pw:
    import os
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None, args=["--no-sandbox"])
    for address in sys.argv[1:] or [str(Path(__file__).resolve().parents[1]/"index.html")]:
        check(browser,address)
    browser.close()
