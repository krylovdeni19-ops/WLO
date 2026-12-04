from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=__import__('os').getenv('CHROMIUM'),args=['--no-sandbox'])
 for file in ['index.html','WLO_v0.3.0.html']:
  p=b.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)));p.on('dialog',lambda d:d.accept());p.goto(Path(file).resolve().as_uri())
  p.fill('#count','4');p.select_option('#angle','90');p.click('#rowAdd');pt=p.evaluate('()=>{let q=new DOMPoint(850,400).matrixTransform(svg.getScreenCTM());return [q.x,q.y]}');p.mouse.click(*pt)
  assert p.evaluate('a.length===4 && a.every(o=>o.r===90)');p.click('[data-tab=analytics]');assert '60 МХ' in p.inner_text('#cards')
  p.click('[data-tab=layout]');p.click('#undo');assert p.evaluate('a.length===0')
  p.click('[data-tab=picking]');p.click('#demo');assert p.locator('#path path').count()>5
  p.select_option('#routeKind','original');assert p.locator('#path path').count()>5
  p.click('[data-tab=analytics]');assert '1,56 мин' in p.inner_text('#cards');assert not errors,errors;p.close()
