"""Exercise concert comparisons at desktop and phone widths without live requests."""
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_BIN"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.set_default_timeout(4500)
                page.wait_for_selector('#score strong')
                assert page.locator('#score strong').inner_text()=='14% overlap'
                page.screenshot(path=str(screenshots/'desktop.png'),full_page=True)
                page.click('[data-view="shared"]')
                assert page.locator('.row').count()==4
                page.locator('.row button').first.click()
                assert 'A #4' in page.locator('#hint').inner_text()
                page.select_option('#examples','1')
                assert page.locator('#score strong').inner_text()=='55% overlap'
                page.set_viewport_size({'width':375,'height':840})
                page.reload()
                page.wait_for_selector('#score strong')
                assert page.locator('#go').bounding_box()['y'] < 840
                page.screenshot(path=str(screenshots/'phone.png'),full_page=True)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.route('https://archive.org/advancedsearch*',lambda r:r.fulfill(json={'response':{'numFound':1,'docs':[
                    {'identifier':'recording','creator':'Example band','coverage':'Glasgow','date':'2024-01-02'}]}}))
                page.route('https://archive.org/metadata/recording',lambda r:r.fulfill(json={'files':[
                    {'title':'Three','format':'VBR MP3','track':1}]}))
                page.fill('#artist','Example band')
                page.click('#go')
                page.click('#results [data-side=A]')
                page.wait_for_selector('#tracks [data-side=A] .row')
                page.click('[data-tab=concerts]')
                page.route('https://geocoding-api.open-meteo.com/**',lambda r:r.fulfill(json={'results':[
                    {'id':123,'name':'Edinburgh','admin1':'Scotland','country_code':'GB'}]}))
                page.click('#presets button:nth-child(2)')
                page.click('#filters summary')
                page.click('#resolve')
                page.select_option('#place','123')
                def lookup(route):
                    assert route.request.post_data_json=={'artistName':'Taylor Swift','year':'2024','cityId':'123','p':'1'}
                    route.fulfill(json={'fetched_at':'2026-01-02T01:00:00Z','data':{'total':1,'itemsPerPage':20,'setlist':[{
                        'artist':{'name':'Artist'},'eventDate':'02-01-2024','url':'https://www.setlist.fm/setlist/test',
                        'sets':{'set':[{'encore':1,'song':[{'name':'Three'}]}]}}]}})
                page.route('**/api/setlistatlas/search',lookup)
                page.click('#go')
                page.click('#results [data-side=B]')
                assert page.locator('#score strong').inner_text()=='100% overlap'
                assert page.locator('#shows a[href^="https://www.setlist.fm/setlist/"]').count()==1
                page.click('[data-tab=paste]')
                page.fill('#songsA','<script>test()\u003c/script>\nThree')
                page.fill('#songsB','Three')
                page.click('#paste button')
                assert page.locator('#score strong').inner_text()=='50% overlap'
                assert page.locator('#tracks script').count()==0
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                assert not errors,errors
                browser.close()
        finally:
            server.shutdown()

if __name__ == '__main__':
    main()
