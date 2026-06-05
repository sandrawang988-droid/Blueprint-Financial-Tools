# Vercel Financial Tools

This folder is the deployable Vercel website for the bilingual calculator hub.

## Current Structure

Root is a language selector:

```text
/                  Language selection page
```

Chinese calculators live under `/zh/`:

```text
/zh/                         Chinese calculator summary page
/zh/college/                 Chinese college tuition calculator
/zh/retire-longevity/        Chinese retirement longevity calculator
/zh/rmd/                     Chinese RMD calculator
/zh/retire-income-gap/       Chinese retirement gap calculator
/zh/financial-aid-survey/    Chinese Google Form redirect
```

English calculators live under `/en/`:

```text
/en/                         English calculator summary page
/en/college/                 English college tuition calculator
/en/retire-longevity/        English retirement longevity calculator
/en/rmd/                     English RMD calculator
/en/retire-income-gap/       English retirement gap calculator
/en/financial-aid-survey/    English Vercel assessment app
```

API routes:

```text
/api/send-report
/api/send-report-en
/api/send-survey-en
```

## Add More Calculators Later

Use specific route names. For example, do not use a broad folder like `/retirement/` if you will have several retirement calculators. Use names like:

```text
/zh/retire-income-gap/
/en/retire-income-gap/
```

For each new calculator, use this pattern:

```text
/zh/new-calculator/
  index.html
/en/new-calculator/
  index.html
```

Then add one card to each summary page:

```text
zh/index.html      Chinese summary page
en/index.html      English summary page
```

Each calculator page should include a back link near the top.

Chinese:

```html
<a class="bp-back" href="../">返回计算器首页</a>
```

English:

```html
<a class="bp-back" href="../">Back to calculators</a>
```

## Deploy Steps

1. Import this folder into Vercel: `vercel-financial-tools`.
2. Keep the framework as static/other if Vercel asks.
3. Deploy.

After deployment:

```text
https://blueprint-financial-tools.vercel.app/
https://blueprint-financial-tools.vercel.app/zh/
https://blueprint-financial-tools.vercel.app/en/
```

## Current Calculators

```text
1. College tuition calculator
2. Retirement longevity calculator
3. RMD calculator
4. Retirement gap calculator
```
