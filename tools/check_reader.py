"""Run against file:// by default, or supply a deployed base URL as the first argument."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else (Path(__file__).resolve().parents[1] / 'index.html').as_uri()

def check(page):
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.set_default_timeout(30000)
    page.goto(url, wait_until='domcontentloaded', timeout=60000)
    loc = page.locator
    expect(loc('.row')).to_have_count(270)
    expect(loc('#lang [aria-pressed=true]')).to_have_text('English')
    assert not page.evaluate("performance.getEntriesByType('resource').some(r=>/\\/(data|translations)\\.js/.test(r.name))")
    field = loc('.query input')
    for value, count in [('4', 1), ('#4', 1), ('#999', 0), ('id:4', 1)]:
        field.fill(value)
        expect(loc('.row')).to_have_count(count)
        if count:
            expect(loc('.row')).to_have_attribute('href', '#4')
    loc('#clear').click()
    loc('[data-kind=findings]').click()
    expect(loc('.row')).to_have_count(4)
    loc('#clear').click()
    loc('[data-save="4"]').click()
    loc('#savedLink').click()
    expect(loc('.row')).to_have_count(1)
    page.reload(wait_until='domcontentloaded')
    expect(loc('.row')).to_have_count(1)
    loc('#indexLink').click()
    expect(loc('.row')).to_have_count(270)
    loc('[data-mode=zh]').click()
    loc('.row[href="#4"]').click()
    expect(loc('#body .summary p')).to_have_count(1,timeout=30000)
    original = loc('#body .summary p').text_content()
    loc('[data-mode=full]').click()
    expect(loc('#body .summary p[lang=zh-CN]')).to_have_count(1,timeout=30000)
    loc('#compare').click()
    expect(loc('.summary p .parallel')).to_have_text(original)
    loc('.summary .cite').first.click()
    expect(loc('#refDialog')).to_be_visible()
    page.keyboard.press('Escape')
    loc('figure img').first.click()
    loc('#zoom').click()
    expect(loc('#viewport.large')).to_be_visible()
    loc('#close').click()
    loc('.toc .return').click()
    field.fill('公开质谱数据')
    expect(loc('.entry .snippet mark').first).to_be_visible()
    loc('.row[href="#4"]').click()
    loc('#hits .next').click()
    expect(loc('mark.here')).to_be_in_viewport()
    loc('#hits .prev').click()
    expect(loc('mark.here')).to_be_in_viewport()
    loc('#hits .dismiss').click()
    expect(loc('#body mark.hit')).to_have_count(0)
    loc('.toc .return').click()
    expect(field).to_have_value('公开质谱数据')
    loc('#clear').click()
    expect(loc('.row')).to_have_count(270)
    loc('.row').nth(30).scroll_into_view_if_needed()
    y = page.evaluate('scrollY')
    loc('.row').nth(30).click()
    expect(loc('article')).to_be_visible()
    loc('.nextLinks a').last.click()
    loc('.toc .return').click()
    expect(loc('.row')).to_have_count(270)
    assert abs(page.evaluate('scrollY') - y) < 12
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors, errors

with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    for width, height in [(1360, 900), (390, 844)]:
        page = browser.new_page(viewport={'width': width, 'height': height}, offline=url.startswith('file:'))
        check(page)
        print('Passed', url, width)
        page.close()
    browser.close()
