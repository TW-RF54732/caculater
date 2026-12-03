# @caculater/lp-core

線性規劃引擎：兩階段單形法、分支界限法（整數與 0-1 變數）、2D 圖解幾何，以及問題模板。不依賴 DOM，可以在瀏覽器或 Node 中使用。

```ts
import { solve, productionTemplate } from "@caculater/lp-core";

const model = productionTemplate.toModel(productionTemplate.defaults());
const result = solve(model); // { status: "optimal", z: 250, x: [5, 10], constraints: [...] }
```

模板的介面說明見專案根目錄的 `PROJECT_STRUCTURE.md`。
