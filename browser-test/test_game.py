"""Headless browser test: load the live Pages game, capture console + screenshots."""
import asyncio, json, time
from playwright.async_api import async_playwright

URL = "https://soccerkid8452.github.io/SHANES-GAME/"
OUT = "browser-test"

async def main():
    console_msgs = []
    page_errors = []
    failed_requests = []
    responses = []

    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
                "--disable-gpu-sandbox",
            ],
        )
        context = await browser.new_context(
            viewport={"width": 1280, "height": 800},
            user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        )
        page = await context.new_page()

        def on_console(msg):
            line = f"[{msg.type}] {msg.text}"
            console_msgs.append(line)
            print("CONSOLE:", line, flush=True)

        def on_page_error(err):
            line = f"PAGEERROR: {err}"
            page_errors.append(line)
            print(line, flush=True)

        def on_request_failed(req):
            line = f"REQFAILED: {req.url} :: {req.failure}"
            failed_requests.append(line)
            print(line, flush=True)

        def on_response(resp):
            responses.append(f"{resp.status} {resp.url}")
            if resp.status >= 400:
                print(f"HTTP {resp.status}: {resp.url}", flush=True)

        page.on("console", on_console)
        page.on("pageerror", on_page_error)
        page.on("requestfailed", on_request_failed)
        page.on("response", on_response)

        print(f"Navigating to {URL}", flush=True)
        try:
            await page.goto(URL, wait_until="domcontentloaded", timeout=60000)
        except Exception as e:
            print(f"goto error: {e}", flush=True)

        # Wait in stages, screenshot + DOM snapshot each stage
        snapshots = []
        for wait_s, label in [(10, "10s"), (30, "40s"), (60, "100s")]:
            print(f"Waiting {wait_s}s ({label})...", flush=True)
            await page.wait_for_timeout(wait_s * 1000)
            shot = f"{OUT}/screenshot-{label}.png"
            await page.screenshot(path=shot, full_page=False)
            print(f"Screenshot saved: {shot}", flush=True)
            try:
                dom = await page.evaluate("""() => {
                    const loading = document.querySelector('#unity-loading');
                    const progress = document.querySelector('#unity-progress-full');
                    const canvas = document.querySelector('#unity-canvas');
                    const warning = document.querySelector('#unity-warning');
                    return {
                        title: document.title,
                        url: location.href,
                        loadingText: loading ? loading.innerText : null,
                        loadingDisplay: loading ? getComputedStyle(loading).display : null,
                        progressWidth: progress ? progress.style.width : null,
                        canvasSize: canvas ? {w: canvas.width, h: canvas.height, cw: canvas.clientWidth, ch: canvas.clientHeight} : null,
                        warningText: warning ? warning.innerText : null,
                        bodyText: document.body.innerText.slice(0, 1000),
                        htmlClass: document.documentElement.className,
                        hasCreateUnityInstance: typeof window.createUnityInstance,
                        hasShaneInstance: typeof window.shaneGameInstance,
                        webgl: (() => { try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch(e){ return 'err:'+e; } })(),
                        wasm: typeof WebAssembly,
                    };
                }""")
                snapshots.append({"label": label, "dom": dom})
                print(f"DOM @{label}: {json.dumps(dom, indent=2)}", flush=True)
            except Exception as e:
                print(f"evaluate error @{label}: {e}", flush=True)

        await browser.close()

    # Write summary
    summary = {
        "url": URL,
        "console": console_msgs,
        "page_errors": page_errors,
        "failed_requests": failed_requests,
        "responses": responses,
        "snapshots": snapshots,
    }
    with open(f"{OUT}/summary.json", "w") as f:
        json.dump(summary, f, indent=2)
    print("=== SUMMARY ===", flush=True)
    print(json.dumps(summary, indent=2)[:8000], flush=True)

asyncio.run(main())
