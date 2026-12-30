# Skin-B pressure injury staging

A web page that suggests the stage of a pressure injury from a photo. Everything runs in the visitor's browser; photos are never uploaded.

**For research and academic exchange only. Not for diagnosis or treatment decisions.**

**Open the web app: https://szcs10132716.github.io/skin-b-pressure-injury/**

The same page for users in mainland China, hosted on ModelScope: https://szcs10132716-skin-b-pressure-injury.ms.show/

[中文说明](#中文说明)

## What it does

- **Stage a wound.** Open a photo, drag a box around the wound, and read the likelihood of six categories (Stage I to IV, deep tissue injury, unstageable). A heat map shows which parts of the photo the suggestion depended on.
- **Train on your cases.** Add a few staged photos of your own (about five per stage). A small classifier is trained in the browser in well under a second and can be saved as a file that holds numbers only.
- The page is in English; the button at the top right switches to Chinese.

## How it works

Skin-B is a vision transformer (ViT-B/14). It starts from DINOv2, continues self-supervised training on 30,406 public skin and wound images, and then learns 189 public skin disease labels from 23,868 images. No pressure injury labels are used in these steps. On this page Skin-B is frozen: it turns the boxed wound into 1,536 numbers, and a logistic regression classifier turns those into six likelihoods.

The built-in classifier was trained on 565 wounds from one hospital and 863 public images (PIID). The file `builtin.json` contains only its parameters.

The heat map hides one square of the photo at a time (up to 169 positions) and records how far the score of the suggested stage falls.

## How well it works

In five-fold cross-validation the built-in classifier staged 67% of the hospital wounds (six categories) and 77% of the public images correctly.

Expect worse results with photos from elsewhere. Trained only on the hospital wounds and used on the public images, the classifier reached a macro-F1 of 0.45; trained on the public images themselves it reached 0.78 (Stages I to IV). Five staged photos per stage from the same source already gave 0.62, so train on your own cases where you can.

## Requirements

A current version of Chrome, Edge, Safari or Firefox. The model (89 MB) is downloaded once and kept in the browser's storage. With WebGPU a photo takes well under a second; without it, about one to a few seconds.

## Run it on your own computer

The page needs a web server because browsers do not load modules from local files. In this folder:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Files

| File | Content |
|---|---|
| `index.html`, `style.css`, `app.js`, `text.js`, `slab.js`, `photo.js` | the page |
| `engine.js` | cropping, scaling, classifier, heat map; no page code, can be reused in Node |
| `worker.js`, `config.js` | loading and running the model; where the model file is fetched from |
| `model/skin-b.onnx` | Skin-B in ONNX format, weights stored in 8 bits. Input `x` [n, 3, 224, 224], output `feat` [n, 1536] |
| `builtin.json` | built-in classifier |
| `samples/` | six cropped wound photos for trying the page |
| `ort/` | ONNX Runtime Web 1.31.1, unmodified apart from gzip compression of the `.wasm` files |

## Licences and sources

- Code of this page: MIT.
- Skin-B weights and `builtin.json`: CC BY-NC-SA 4.0, non-commercial use only, because some of the training data exclude commercial use.
- ONNX Runtime Web: MIT, Microsoft Corporation.
- Sample photos in `samples/`: all rights reserved. They show parts of wounds treated at the authors' hospital and are provided for trying this page only; please do not copy or reuse them. The built-in classifier was trained on them among others, so its suggestions for these photos do not show how accurate it is.

Pretraining data and starting point:

| Source | Licence |
|---|---|
| [DINOv2](https://doi.org/10.48550/arXiv.2304.07193), Meta AI | Apache 2.0 |
| [SCIN](https://doi.org/10.1001/jamanetworkopen.2024.46615), Google | SCIN Data Use License |
| [Fitzpatrick17k](https://doi.org/10.1109/CVPRW53098.2021.00201) | CC BY-NC-SA 3.0 |
| [PAD-UFES-20](https://doi.org/10.1016/j.dib.2020.106221) | CC BY 4.0 |
| [Lower limb and feet wound images](https://doi.org/10.17632/hsj38fwnvr.3) | CC BY 4.0 |
| [CO2Wounds-V2](https://doi.org/10.1109/ICIP51287.2024.10647641) | CC BY-NC 3.0 |

Public pressure injury images used for the built-in classifier: [PIID](https://doi.org/10.1007/s00521-022-07274-6). No image from any of these data sets is included here.

---

## 中文说明

这个网页根据照片给出压力性损伤的分期建议。全部计算在访问者的浏览器里完成，照片不会上传。

**仅供科研与学术交流，不用于诊断或治疗决策。**

中国大陆访问地址（魔搭社区，内容相同）：https://szcs10132716-skin-b-pressure-injury.ms.show/

- **判断分期**：打开照片，拖动框出创面，即可看到六种分期（Ⅰ～Ⅳ期、深部组织损伤、不可分期）的可能性；热力图显示该建议依赖照片的哪些部位。
- **用自己的病例训练**：每期添加约 5 张已分期的照片，浏览器在一秒内训练出一个小型分类器，可以保存为只含数值的文件。
- 页面默认英文，右上角按钮可切换为中文。

模型 Skin-B 以 DINOv2 为起点，先用 30,406 张公开的皮肤与创面图像继续自监督训练，再用其中 23,868 张图像学习 189 类公开的皮肤病名称，两步都没有使用压力性损伤标注。内置分类器用一家医院的 565 处创面和 863 张公开图像（PIID）训练，文件中只有参数，不含照片。

五折交叉验证中，内置分类器对医院创面判对 67%（六种分期），对公开图像判对 77%。用于其他来源的照片时效果会变差：只用医院创面训练的分类器用于公开图像，宏 F1 为 0.45，用公开图像自身训练时为 0.78（Ⅰ～Ⅳ期）；每期只有 5 张同来源的已分期照片，也能达到 0.62。因此建议用自己的病例训练分类器。

在自己的电脑上运行：在本文件夹中执行 `python -m http.server 8000`，再用浏览器打开 http://localhost:8000。

网页代码采用 MIT 许可；模型权重和内置分类器采用 CC BY-NC-SA 4.0，只能用于非商业用途。训练数据的来源与许可见上表。

`samples/` 中的六张示例照片是作者所在医院的创面局部照片，保留所有权利，只供试用本网页，请勿复制或转用。这些照片已包含在内置分类器的训练数据中，网页对它们的判断不能说明准确率。
