"""Run against a local preview: python tests/browser.py. Requires Python Playwright and Chromium."""
import asyncio
import os
from playwright.async_api import async_playwright, expect

async def run():
    base = os.environ.get("BRIEF_URL", "http://127.0.0.1:3187")
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(headless=True, executable_path=os.environ.get("CHROME_PATH"))
        page = await browser.new_page(viewport={"width": 1400, "height": 900})
        errors, requests = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("request", lambda r: requests.append(r) if r.url.endswith("/api/analyze") else None)
        await page.goto(base, wait_until="networkidle")
        text = page.get_by_role("textbox", name="Текст встречи")
        submit = page.locator("button[type=submit]")
        await submit.click()
        await expect(page.locator("form").get_by_role("alert")).to_contain_text("Введите текст")
        await text.fill("    ")
        await submit.click()
        assert len(requests) == 0
        await page.get_by_role("button", name="Как пользоваться").click()
        await expect(page.get_by_role("dialog")).to_be_visible()
        await page.keyboard.press("Escape")
        await page.get_by_role("button", name="Вставить пример").click()
        original = await text.input_value()
        # The UI fixture intercepts requests only in this isolated browser context.
        response = {"summary": "Первую версию выпустят в пятницу.", "tasks": [
            {"description":"Подготовить макет","assignee":"Аня","dueDate":None},
            {"description":"Проверить форму","assignee":"Борис","dueDate":None}]}
        stage = "error"
        release = asyncio.Event()
        async def api(route):
            if stage == "error":
                await route.fulfill(status=504, json={"error":"Анализ занял слишком много времени."})
            elif stage == "broken":
                await route.fulfill(json={"summary":[]})
            else:
                await release.wait()
                await route.fulfill(json=response)
        await page.route("**/api/analyze", api)
        await submit.click()
        await expect(page.locator("form").get_by_role("alert")).to_contain_text("слишком много времени")
        assert await text.input_value() == original
        stage = "broken"
        await submit.click()
        await expect(page.locator("form").get_by_role("alert")).to_contain_text("неожиданном формате")
        stage = "ok"
        await submit.click()
        await expect(submit).to_be_disabled()
        assert len(requests) == 3
        release.set()
        await expect(page.get_by_text("Ответственный · Аня")).to_be_visible()
        assert await page.get_by_text("Срок · пятница").count() == 0
        await page.context.grant_permissions(["clipboard-read", "clipboard-write"])
        await page.get_by_role("button", name="Скопировать").click()
        assert "Борис" in await page.evaluate("navigator.clipboard.readText()")
        await page.screenshot(path="/tmp/meeting-brief-desktop.png")
        await page.set_viewport_size({"width":390,"height":844})
        response = {"summary":"Обсудили продажи.","tasks":[]}
        await text.fill("Обсудили продажи. Поручений нет.")
        await submit.click()
        await expect(page.get_by_text("На этой встрече задач не зафиксировано.")).to_be_visible()
        assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        await page.screenshot(path="/tmp/meeting-brief-mobile.png", full_page=True)
        response = {"summary":"Уточнили отчёт.","tasks":[{"description":"Прислать отчёт","assignee":"Ира","dueDate":"до вторника"},{"description":"Обновить инструкцию","assignee":None,"dueDate":None}]}
        await text.fill("Ира пришлёт отчёт до вторника. Нужно обновить инструкцию.")
        await submit.click()
        await expect(page.get_by_text("Срок · до вторника")).to_be_visible()
        await text.fill("а"*20_000)
        assert len(await text.input_value()) == 20_000
        assert not errors, errors
        # Real server validation; this input never reaches a model.
        invalid = await page.request.post(base+"/api/analyze",data={"text":"   "})
        assert invalid.status == 400
        # Successful reports persist without accounts and reopen with their source text.
        await page.reload(wait_until="networkidle")
        await expect(page.get_by_role("button", name="Войти", exact=True)).to_have_count(0)
        await page.get_by_role("button", name="История", exact=False).click()
        history = page.get_by_role("dialog")
        await expect(history.locator(".history-entry")).to_have_count(3)
        await history.get_by_role("button", name="Уточнили отчёт.", exact=False).click()
        await expect(history.get_by_text("Ответственный · Ира")).to_be_visible()
        await history.get_by_text("Исходный текст встречи", exact=True).click()
        await expect(history.get_by_text("Ира пришлёт отчёт до вторника. Нужно обновить инструкцию.", exact=True)).to_be_visible()
        await page.keyboard.press("Escape")
        await browser.close()
        print("PASS: empty/blank, loading, retry, malformed response, copy, desktop/mobile, long text, API validation, history persistence/report/source, no login.")
asyncio.run(run())
