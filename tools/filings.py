"""Builds projects/filings/ data from SEC annual reports. Run from the repository root: python3 tools/filings.py
Pass a folder of saved facts-TICKER.json files to skip the download."""
import csv, datetime, json, sys, urllib.request
from pathlib import Path

CHAINS = [("WMT", "Walmart", 104169), ("COST", "Costco", 909832), ("KR", "Kroger", 56873),
          ("ACI", "Albertsons", 1646972), ("PUSH", "Publix", 81061), ("BJ", "BJ’s Wholesale Club", 1531152),
          ("SFM", "Sprouts", 1575515), ("IMKTA", "Ingles", 50493), ("WMK", "Weis Markets", 105418),
          ("GO", "Grocery Outlet", 1771515), ("VLGEA", "Village (ShopRite)", 103595), ("NGVC", "Natural Grocers", 1547459)]
CONTRACT = "RevenueFromContractWithCustomerExcludingAssessedTax"
# The industry sample: the five largest shares of US food and beverage spending (Numerator, year to September 2026)
# plus Ahold Delhaize USA, the next-largest supermarket company by US sales (NRF Top 100 Retailers 2026)
LEADERS = {"WMT", "COST", "KR", "ACI", "PUSH", "AD"}
# Ahold Delhaize files in Europe. US segment, $ millions, from page 12 of this PDF
AHOLD = "https://media.aholddelhaize.com/media/ujhbqgnt/performance-review-annual-report-2025.pdf"
AHOLD_YEARS = {"2023-01-01": (57959, 2733), "2023-12-31": (59055, 2210), "2024-12-29": (58639, 2392), "2025-12-28": (59830, 2566)}
LINES = [  # key, label, tags in order of preference, exceptions by company
    ("revenue", "Revenue", [CONTRACT, "Revenues", "SalesRevenueNet"], {"WMT": ["Revenues"], "PUSH": ["Revenues"], "IMKTA": ["Revenues"]}),
    ("cogs", "Cost of sales", ["CostOfRevenue", "CostOfGoodsAndServicesSold", "CostOfGoodsAndServiceExcludingDepreciationDepletionAndAmortization",
                               "CostOfGoodsSoldExcludingDepreciationDepletionAndAmortization"], {}),
    ("opinc", "Operating income", ["OperatingIncomeLoss"], {}),
    ("net", "Net income", ["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic"], {}),
    ("cfo", "Cash from operations", ["NetCashProvidedByUsedInOperatingActivities"], {}),
    ("capex", "Capital spending", ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"], {"ACI": ["PaymentsToAcquireProductiveAssets"]}),
    ("inv", "Inventory", ["InventoryNet", "RetailRelatedInventoryMerchandise", "InventoryFinishedGoodsNetOfReserves"], {}),
    ("ca", "Current assets", ["AssetsCurrent"], {}),
    ("cl", "Current liabilities", ["LiabilitiesCurrent"], {})]


def facts(ticker, cik):
    if len(sys.argv) > 1:
        return json.loads(Path(sys.argv[1], f"facts-{ticker}.json").read_text())["facts"]["us-gaap"]
    url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{cik:010d}.json"
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; portfolio-chart-script)"})
    return json.load(urllib.request.urlopen(request, timeout=30))["facts"]["us-gaap"]


def annual(gaap, tag):
    """Year end -> (value, filing), keeping the most recently filed version of each full year."""
    found = {}
    for r in gaap.get(tag, {}).get("units", {}).get("USD", []):
        if not r["form"].startswith("10-K"):
            continue
        if "start" in r:
            days = (datetime.date.fromisoformat(r["end"]) - datetime.date.fromisoformat(r["start"])).days
            if not 350 < days < 380:
                continue
        if r["end"] not in found or r["filed"] >= found[r["end"]][2]:
            found[r["end"]] = (r["val"], r["accn"], r["filed"])
    return found


out, rows = {"lines": [[k, n] for k, n, *_ in LINES], "companies": []}, []
for ticker, name, cik in CHAINS:
    gaap, data = facts(ticker, cik), {}
    for key, _, tags, special in LINES:
        data[key] = {}
        for tag in special.get(ticker, tags):
            for end, v in annual(gaap, tag).items():
                data[key].setdefault(end, v)
    # Some chains report gross profit instead of cost of sales
    for end, (gross, filing, filed) in annual(gaap, "GrossProfit").items():
        if end in data["revenue"]:
            data["cogs"].setdefault(end, (data["revenue"][end][0] - gross, filing, filed))
    if ticker == "KR":  # Kroger reports FIFO inventory and the LIFO reserve separately
        reserve = annual(gaap, "InventoryLIFOReserve")
        for end, (value, filing, filed) in annual(gaap, "FIFOInventoryAmount").items():
            if end in reserve:
                data["inv"][end] = (value - reserve[end][0], filing, filed)
    ends = sorted(data["revenue"])[-10:]
    get = lambda key, i: [data[key][e][i] if e in data[key] else None for e in ends]
    company = {"id": ticker, "name": name, "leader": ticker in LEADERS, "cik": cik, "years": ends,
               "values": {k: [None if v is None else round(v / 1e6, 3) for v in get(k, 0)] for k, *_ in LINES},
               "filings": {k: get(k, 1) for k, *_ in LINES}}
    out["companies"].append(company)
    for key, label, *_ in LINES:
        rows += [[name, e, label, v, f] for e, v, f in zip(ends, company["values"][key], company["filings"][key]) if v is not None]
    print(name, ends[0], ends[-1], len(ends), {k: v.count(None) for k, v in company["values"].items() if None in v})

ends = list(AHOLD_YEARS)
values = {k: [None] * len(ends) for k, *_ in LINES}
values["revenue"], values["opinc"] = ([v[i] for v in AHOLD_YEARS.values()] for i in (0, 1))
out["companies"].append({"id": "AD", "name": "Ahold Delhaize USA", "leader": True, "years": ends, "values": values,
                         "filings": {k: [AHOLD if v is not None else None for v in values[k]] for k in values}})
rows += [["Ahold Delhaize USA", e, label, values[k][i], AHOLD] for k, label, *_ in LINES for i, e in enumerate(ends) if values[k][i] is not None]

Path("projects/filings/data.json").write_text(json.dumps(out, separators=(",", ":")))
with open("projects/filings/filings-data.csv", "w", newline="") as f:
    w = csv.writer(f, lineterminator="\n")
    w.writerow(["company", "year_end", "line", "usd_millions", "source"])
    w.writerows(rows)
