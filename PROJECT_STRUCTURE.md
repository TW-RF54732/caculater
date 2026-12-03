# 專案結構

架構是「引擎 + 模板」：同一套求解引擎，搭配不同的模板負責輸入方式和結果說明。

```
caculater/
├── packages/lp-core/        運算核心（獨立函式庫，沒有 DOM）
│   ├── src/
│   │   ├── model.ts         LpModel 型別、createLpModel、validateLpModel
│   │   ├── simplex.ts       兩階段單形法、影子價格
│   │   ├── solve.ts         solve()：LP 直接解；int/bin 用分支界限法
│   │   ├── text.ts          formatModel / parseModel：模型與數學式文字互轉
│   │   ├── geometry.ts      2D 圖解：可行區域、頂點、Z* 線
│   │   ├── templates/       模板：general、allocation（生產、配方）、transport、assignment
│   │   └── index.ts         對外匯出
│   └── test/                vitest
├── src/                     React 介面
│   ├── App.tsx              計算機：上方計算區（表格＋數學式），下方結果；頂部傳統／畫布切換
│   ├── workspace.ts         狀態：一個 LpModel（存在 localStorage）、即時求解
│   ├── calc/                計算區：ModelTable、FormulaEditor（與表格雙向同步）、ExamplesMenu
│   ├── results/             共用結果面板、數學模型預覽、2D 圖
│   ├── components/fields.tsx 共用輸入元件
│   ├── format.ts            數字與式子格式化
│   └── styles.css           樣式（沿用 Zyninote 的色彩與字級 token）
├── legacy/ai-parser/        暫停中的 AI 文字解析（未接進介面）
└── index.html
```

## 模板

每個模板都是 `packages/lp-core/src/templates/types.ts` 的 `Template<P>`：

| 欄位 | 用途 |
|---|---|
| `defaults()` | 預設參數 |
| `examples` | 範例（「插入範例」選單列出，載入時轉成一般模型） |
| `editor` | 保留欄位；目前介面不再依它切換輸入表格 |
| `toModel(params)` | 參數 → `LpModel` |
| `warnings(params)` | 求解前的提示（例如運輸問題供需不平衡） |
| `report(params, solution)` | 模板專屬的結果摘要與表格（例如運輸量矩陣） |

新增模板的步驟：在 `templates/` 加檔案並註冊到 `templates/index.ts`。範例會自動出現在「插入範例」選單。

## 規則

- `packages/lp-core` 不可以使用 `window` 或 `document`，也不可以 import `src/`。
- 運輸模型的限制式順序固定：先列供給，再列需求。指派模型也一樣：先列人員，再列任務。`report()` 依照這個順序讀取結果。
- 整數模型沒有影子價格，`solve()` 回傳 `shadowPrice: null`。
