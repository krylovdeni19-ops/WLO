"""Проверка расчёта на учебном плане в браузере."""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM") or None,args=["--no-sandbox"])
    for file in sys.argv[1:] or ["index.html","WLO_v0.3.0.html"]:
        page=browser.new_page(viewport={"width":1400,"height":920})
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("dialog",lambda d:d.accept())
        page.goto(Path(file).resolve().as_uri())
        click=lambda key:page.locator("#"+key).click()
        page.click("[data-tab=picking]")
        click("demo")
        print(page.inner_text("#report"),flush=True)
        assert page.evaluate("results[0].better.meters<results[0].original.meters && results[0].units===5 && results[0].stops===3")
        assert page.evaluate("JSON.stringify(results[0].better.points[0])===JSON.stringify(results[0].better.points.at(-1))")
        click("makeBase")
        page.evaluate("a[0].x+=80;render()")
        click("calculate")
        assert "после перестановки" in page.inner_text("#report")
        with page.expect_download() as downloaded: click("save")
        click("returnBase")
        assert page.evaluate("a[0].x===850")
        page.set_input_files("#file",downloaded.value.path())
        page.wait_for_function("a[0].x===930")
        click("calculate")
        assert "после перестановки" in page.inner_text("#report")
        page.fill("#task","02.01.01\n\n04.01.01")
        click("calculate")
        assert page.evaluate("results.length===2")
        page.fill("#task","90.05.01")
        click("calculate")
        assert "90.05.01" in page.inner_text("#report") and not page.locator("#path polyline").count()
        page.fill("#task","02.01.01")
        page.evaluate("a.push({...a[0],id:'block',obs:true,new:false,n:0,w:2500,d:1100,y:a[0].y+20.4});render()")
        click("calculate")
        assert "нет места" in page.inner_text("#report")
        assert not errors,errors
        page.close()
    browser.close()
