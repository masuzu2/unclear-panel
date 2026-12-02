"""UI test for unclear panel — presets, engine toggle, settings dialog, queue render."""
import sys
from playwright.sync_api import sync_playwright

URL = 'http://localhost:52230'
failures = []

def check(name, cond):
    print(('PASS' if cond else 'FAIL'), name)
    if not cond:
        failures.append(name)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 400, 'height': 760})
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_load_state('networkidle')

    check('no console errors on load', not errors)

    # default selection
    sel = page.evaluate("window.ui.getSelectedSettings()")
    check('default preset normal 1.0', sel['preset'] == 'normal' and sel['blurAmount'] == 1.0)
    check('default interp fps 5x', sel['interpFps'] == '5x')
    check('default engine svp', sel['engine'] == 'svp')

    # click each preset
    for pid, amount in [('#preset-low', 0.3), ('#preset-medium', 0.5), ('#preset-max', 1.2), ('#preset-normal', 1.0)]:
        page.click(pid)
    sel = page.evaluate("window.ui.getSelectedSettings()")
    check('preset click updates selection', sel['preset'] == 'normal' and sel['blurAmount'] == 1.0)
    check('exactly one preset selected', page.eval_on_selector_all('.preset.selected', 'els => els.length') == 1)

    # engine toggle
    page.click('#engine .toggle-opt[data-engine="rife"]')
    check('engine toggles to rife', page.evaluate("window.ui.getSelectedSettings()")['engine'] == 'rife')
    page.click('#engine .toggle-opt[data-engine="svp"]')

    # custom fps
    page.select_option('#interp-fps', 'custom')
    page.fill('#interp-fps-custom', '900')
    check('custom fps read back', page.evaluate("window.ui.getSelectedSettings()")['interpFps'] == '900')
    page.select_option('#interp-fps', '5x')
    check('custom input hidden again', page.eval_on_selector('#interp-fps-custom', 'el => el.classList.contains("hidden")'))

    # settings dialog
    check('dialog hidden initially', page.eval_on_selector('#settings-dialog', 'el => el.classList.contains("hidden")'))
    page.click('#settings-btn')
    check('dialog opens', page.eval_on_selector('#settings-dialog', 'el => !el.classList.contains("hidden")'))
    page.fill('#set-quality', '20')
    page.click('#settings-close')
    check('dialog closes', page.eval_on_selector('#settings-dialog', 'el => el.classList.contains("hidden")'))
    check('quality persisted', page.evaluate("window.ui.getSelectedSettings()")['quality'] == '20')

    # queue render
    page.evaluate("""window.ui.renderQueue([
        {name:'seq-one', state:'done'},
        {name:'seq-two', state:'rendering', progress:42.6},
        {name:'seq-three', state:'error', error:'boom'},
        {name:'seq-four', state:'exporting'}
    ])""")
    check('4 jobs rendered', page.eval_on_selector_all('#job-list .job', 'els => els.length') == 4)
    check('done state shown', page.eval_on_selector('#job-list .job:nth-child(1) .job-state', 'el => el.textContent') == '✔ done')
    check('progress % shown', '43' in page.eval_on_selector('#job-list .job:nth-child(2) .job-state', 'el => el.textContent'))
    check('error message shown', 'boom' in page.eval_on_selector('#job-list .job:nth-child(3) .job-state', 'el => el.textContent'))
    check('exporting shows uncancellable label', 'cannot be cancelled' in page.eval_on_selector('#job-list .job:nth-child(4) .job-state', 'el => el.textContent'))
    check('cancel button only on rendering job', page.eval_on_selector_all('#job-list .cancel', 'els => els.length') == 1)
    bar = page.eval_on_selector('#job-list .job:nth-child(2) .bar > div', 'el => el.style.width')
    check('progress bar width', bar == '42.6%')

    # mock contract (Task 3)
    check('mock host is browser', page.evaluate("window.unc.host") == 'browser')
    seq = page.evaluate("window.unc.getSequenceInfo()")
    check('mock sequence info fields', seq['ok'] and seq['name'] == 'my-amazing-seq' and seq['fps'] == 60 and 'projectPath' in seq)
    check('mock exportSequence resolves ok', page.evaluate("window.unc.exportSequence('C:\\\\x\\\\out.mov','')")['ok'])
    check('mock importFile resolves ok', page.evaluate("window.unc.importFile('C:\\\\x\\\\out.mp4')")['ok'])
    check('mock revealFolder resolves ok', page.evaluate("window.unc.revealFolder('C:\\\\x')")['ok'])

    # --- e2e flow 1: full job lifecycle with stubbed render (Task 6) ---
    page.evaluate("""() => {
        window.engine.render = function(cli, cfg, inp, out, handlers) {
            return new Promise((resolve) => {
                let p = 0;
                const t = setInterval(() => {
                    p += 25; handlers.onProgress(p);
                    if (p >= 100) { clearInterval(t); resolve({code: 0, cancelled: false}); }
                }, 150);
            });
        };
    }""")
    page.click('#render-btn')
    page.wait_for_selector('#job-list .job.state-done', timeout=15000)
    done_state = page.eval_on_selector('#job-list .job.state-done .job-state', 'el => el.textContent')
    check('e2e job reaches done', 'done' in done_state)

    # --- e2e flow 2: cancel mid-render ---
    page.evaluate("""() => {
        window.engine.render = function(cli, cfg, inp, out, handlers) {
            let resolveP;
            const pr = new Promise((resolve) => {
                resolveP = resolve;
                let p = 0;
                const t = setInterval(() => { p += 5; handlers.onProgress(p); }, 120);
            });
            pr.cancel = () => resolveP({code: -1, cancelled: true});
            return pr;
        };
    }""")
    page.click('#render-btn')
    page.wait_for_selector('#job-list .job.state-rendering .cancel', timeout=10000)
    page.click('#job-list .job.state-rendering .cancel')
    page.wait_for_selector('#job-list .job.state-cancelled', timeout=10000)
    check('e2e cancel reaches cancelled state', True)

    # console error sweep after all flows
    check('no console errors at end', not errors)

    browser.close()

print('---')
print('FAILURES:', failures if failures else 'none')
sys.exit(1 if failures else 0)
