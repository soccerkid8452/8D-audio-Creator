"""Open the deployed Unity game in Chromium, start a ride, and save visual evidence."""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

URL = "https://soccerkid8452.github.io/SHANES-GAME/?visual=latest"
OUT = Path("browser-test/output")
OUT.mkdir(parents=True, exist_ok=True)

async def main():
    errors = []
    game_data_responses = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(
            headless=True,
            args=["--no-sandbox", "--disable-dev-shm-usage", "--use-angle=swiftshader",
                  "--enable-unsafe-swiftshader", "--disable-gpu-sandbox"],
        )
        page = await browser.new_page(
            viewport={"width": 1280, "height": 800},
            device_scale_factor=1,
            user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36",
        )
        # Let the Pages deployment kicked off by the asset commit finish before navigating.
        print("Waiting for Pages deployment to settle...")
        await page.wait_for_timeout(60000)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("requestfailed", lambda req: errors.append(f"request failed: {req.url} {req.failure}"))
        page.on("response", lambda resp: game_data_responses.append({
            "status": resp.status,
            "url": resp.url,
            "content_length": resp.headers.get("content-length"),
        }) if "/extracted/Web.data" in resp.url else None)
        response = await page.goto(URL, wait_until="domcontentloaded", timeout=90000)
        print("Page response:", response.status if response else None)
        await page.wait_for_function(
            "() => window.shaneGameInstance && document.querySelector('#unity-loading') "
            "&& getComputedStyle(document.querySelector('#unity-loading')).display === 'none'",
            timeout=180000,
        )
        await page.wait_for_timeout(3000)
        canvas = page.locator("#unity-canvas")
        rect = await canvas.bounding_box()
        print("Canvas bounding box:", rect)
        print("Canvas state:", await page.evaluate("""() => ({
            title: document.title,
            canvas: (()=>{const c=document.querySelector('#unity-canvas'); return c && {width:c.width,height:c.height}})(),
            game: typeof window.shaneGameInstance,
            warnings: document.querySelector('#unity-warning')?.innerText || ''
        })"""))
        await page.screenshot(path=OUT / "01-menu.png")
        if not rect:
            raise RuntimeError("Unity canvas has no visible bounding box")
        # PLAY button is in the lower-left quadrant of the menu canvas.
        click_x = rect["x"] + rect["width"] * 0.24
        click_y = rect["y"] + rect["height"] * 0.76
        print(f"Clicking PLAY at ({click_x:.1f}, {click_y:.1f})")
        await page.mouse.click(click_x, click_y)
        await page.wait_for_timeout(3500)
        await page.screenshot(path=OUT / "02-after-play.png")
        # Try another click at the same location if the game used a confirmation transition.
        await page.mouse.click(click_x, click_y)
        await page.wait_for_timeout(6500)
        await page.screenshot(path=OUT / "03-ride.png")
        result = {
            "url": URL,
            "http_status": response.status if response else None,
            "canvas_rect": rect,
            "game_data_responses": game_data_responses,
            "errors": errors,
            "screenshot_files": [str(x) for x in sorted(OUT.glob("*.png"))],
        }
        (OUT / "summary.json").write_text(json.dumps(result, indent=2))
        print(json.dumps(result, indent=2))
        await browser.close()
        if errors:
            raise RuntimeError(f"Browser reported errors: {errors}")

asyncio.run(main())
