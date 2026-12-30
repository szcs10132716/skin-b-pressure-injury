// Every word on the page, in both languages.
const L = (name, url) => `<a href="${url}" target="_blank" rel="noopener">${name}</a>`;
const SCIN = 'https://doi.org/10.1001/jamanetworkopen.2024.46615', F17K = 'https://doi.org/10.1109/CVPRW53098.2021.00201', PAD = 'https://doi.org/10.1016/j.dib.2020.106221', LIMB = 'https://doi.org/10.17632/hsj38fwnvr.3';
const CO2 = 'https://doi.org/10.1109/ICIP51287.2024.10647641', DINO = 'https://doi.org/10.48550/arXiv.2304.07193', PIID = 'https://doi.org/10.1007/s00521-022-07274-6', ORT = 'https://onnxruntime.ai', PHOTOS = 'https://github.com/FU-MedicalAI/PIID';
export const T = {
  en: {
    other: '中文', otherLang: 'zh-CN',
    title: 'Skin-B pressure injury staging',
    lead: 'Box a wound in a photo to see its suggested stage. The photo stays on this device: all computing happens in your browser.',
    tabStage: 'Stage a wound', tabTeach: 'Train on your cases', tabAbout: 'About',
    choose: 'Choose a photo', drop: 'or drop one here (JPG or PNG)', samples: 'No photo at hand? Try one of these:', sample: 'Sample photo {i}', elsewhere: `No photo at hand? The public ${L('PIID collection', PHOTOS)} has some.`,
    hintBox: 'Drag on the photo to box the wound: include its edge, leave out most of the healthy skin. Corners can be dragged.',
    another: 'Another photo', back: 'Sample photos', whole: 'Use whole photo', showMap: 'Show heat map', hideMap: 'Hide heat map', stopMap: 'Stop',
    less: 'matters less', more: 'matters more',
    mapNote: 'Squares of the photo were hidden one at a time ({n} positions). The warmer the colour, the more the score for {stage} fell when the square centred there was hidden.',
    scale: 'Six categories and how deep each one goes', suggested: 'Suggested stage',
    more1: '{p}% likelihood. Next: {s}, {q}%.',
    which: 'Classifier in use',
    builtin: 'Built-in, trained on 565 wounds from one hospital and 863 public photos', own: 'Yours, trained on {n} photos', ownNone: 'Yours (build one under “Train on your cases”)',
    downloading: 'Downloading the model: {a} of {b} MB. This happens once; later visits reuse it.', starting: 'Starting the model', working: 'Reading the photo', mapping: 'Hiding area {i} of {n}',
    errPhoto: 'This file could not be opened as a picture. Use a JPG or PNG photo.', errNet: 'The model could not be downloaded. Check the connection, then choose the photo again.', errRun: 'The model could not run in this browser. Try a current version of Chrome, Edge or Safari.',
    stages: ['Stage I', 'Stage II', 'Stage III', 'Stage IV', 'Deep tissue injury', 'Unstageable'], short: ['I', 'II', 'III', 'IV', 'DTI', 'Unst.'],
    about6: ['Intact skin, redness that does not fade when pressed', 'Partial skin loss, dermis exposed', 'Full skin loss, fat visible', 'Muscle, tendon or bone exposed', 'Deep red, maroon or purple; damage lies underneath', 'Full skin loss, depth hidden by slough or eschar'],
    layers: ['dermis', 'fat', 'muscle', 'bone'],
    teachHead: 'Build a classifier from your own staged photos',
    teachLead: 'Add photos for the stages you see in your practice. Five per stage is a good start; ten to twenty is better. Skin-B describes each photo in numbers, and a small classifier learns from them here in your browser. Click a photo to box its wound; without a box, the middle of the photo is used.',
    add: 'Add photos', count: '{n} photos', count1: '1 photo', train: 'Train the classifier', clear: 'Remove all photos', open: 'Open a saved classifier',
    need: 'Add at least 3 photos to each of two or more stages.', reading: 'Reading photo {i} of {n}', training: 'Training',
    trained: 'Trained on {n} photos in {t} s. Checked photo by photo with classifiers that had not seen the photo: {k} of {n} staged correctly ({p}%).',
    opened: 'Opened a classifier trained on {n} photos.', badFile: 'This file is not a classifier saved from this page.', skipped: 'Photos outlined in red could not be opened and were left out.', tooMany: 'This page handles up to 300 photos; the rest were left out.',
    use: 'Use it to stage a wound', save: 'Save the classifier', saveNote: 'The saved file holds numbers only, no photos.', done: 'Done', remove: 'Remove this photo',
    research: 'For research and academic exchange only. Not for diagnosis or treatment decisions. Every stage must be confirmed by a clinician.', mirrors: 'Also available at',
    about: `<h2>What this is</h2>
<p>Skin-B is an image model pretrained on 30,406 public photos of skin and wounds. No pressure injury labels were used to build it. A small classifier turns its description of a wound into one of six categories.</p>
<h3>How well it works</h3>
<p>We compared Skin-B with general-purpose image models when only 5, 10 or 20 staged wounds per stage were available for training. The measure is macro-F1, which gives all six categories equal weight (1 is perfect). On 565 wounds from one hospital Skin-B reached 0.60 on average, against 0.49 for an ImageNet model. On 863 public photos the gain was small: 0.66 against 0.64.</p>
<p>The built-in classifier on this page was trained on all 1,428 of these photos. In five-fold cross-validation it staged 67% of the hospital wounds and 77% of the public photos correctly.</p>
<h3>What to keep in mind</h3>
<ul><li>A photo cannot replace touch, depth measurement or the patient’s history.</li><li>Redness and purple discolouration are harder to see on dark skin.</li><li>Expect worse results with photos from elsewhere. On the public photos, a classifier trained only on the hospital wounds reached a macro-F1 of 0.45, and one trained on the public photos themselves 0.78 (Stages I to IV). Even five staged photos per stage from the same source did better, at 0.62. That is why this page lets you train on your own cases.</li></ul>
<h3>Privacy</h3>
<p>Photos are opened and analysed on this device and are not sent anywhere. The page downloads the model once and keeps it in the browser’s storage.</p>
<h3>Data and licences</h3>
<p>Pretraining started from ${L('DINOv2', DINO)} (Apache 2.0) and used ${L('SCIN', SCIN)} (SCIN Data Use License), ${L('Fitzpatrick17k', F17K)} (CC BY-NC-SA 3.0), ${L('PAD-UFES-20', PAD)} (CC BY 4.0), ${L('a lower-limb and foot wound set', LIMB)} (CC BY 4.0) and ${L('CO2Wounds-V2', CO2)} (CC BY-NC 3.0). The public pressure injury photos come from ${L('PIID', PIID)}. The page runs the model with ${L('ONNX Runtime Web', ORT)} (MIT).</p>
<p>Because some of these data sets exclude commercial use, the model and this page may be used for non-commercial research only.</p>
<p>The six sample photos show parts of wounds treated at the authors’ hospital. The built-in classifier was trained on them among others, so its suggestions for these photos do not show how accurate it is. They are here for trying this page only; please do not copy or reuse them.</p>
<h3>Citation</h3>
<p>A paper describing this work is being prepared for publication. Until it appears, please cite this page.</p>`,
  },
  zh: {
    other: 'English', otherLang: 'en',
    title: 'Skin-B 压力性损伤分期',
    lead: '在照片上框出创面，即可看到分期建议。照片不离开您的设备：全部计算都在浏览器里完成。',
    tabStage: '判断分期', tabTeach: '用自己的病例训练', tabAbout: '说明',
    choose: '选择照片', drop: '或把照片拖到这里（JPG 或 PNG）', samples: '手边没有照片？可以试试这些：', sample: '示例照片 {i}', elsewhere: `手边没有照片？可以从公开的 ${L('PIID 图库', PHOTOS)}下载。`,
    hintBox: '在照片上拖动，框出创面：包括创面边缘，少留正常皮肤。四角可以拖动调整。',
    another: '换一张照片', back: '示例照片', whole: '使用整张照片', showMap: '显示热力图', hideMap: '隐藏热力图', stopMap: '停止',
    less: '影响小', more: '影响大',
    mapNote: '用方块逐次遮住照片（共 {n} 个位置）。颜色越暖，表示遮住以该处为中心的方块后，{stage}的得分下降越多。',
    scale: '六种分期及各自的损伤深度', suggested: '分期建议',
    more1: '可能性 {p}%。其次为{s}，{q}%。',
    which: '使用的分类器',
    builtin: '内置：用一家医院的 565 处创面和 863 张公开照片训练', own: '自己的：用 {n} 张照片训练', ownNone: '自己的（在“用自己的病例训练”中建立）',
    downloading: '正在下载模型：{a} / {b} MB。只需下载一次，以后打开直接使用。', starting: '正在启动模型', working: '正在分析照片', mapping: '正在遮挡第 {i} / {n} 个位置',
    errPhoto: '这个文件无法作为图片打开。请使用 JPG 或 PNG 照片。', errNet: '模型没有下载成功。请检查网络，然后重新选择照片。', errRun: '模型无法在此浏览器中运行。请使用新版 Chrome、Edge 或 Safari。',
    stages: ['Ⅰ期', 'Ⅱ期', 'Ⅲ期', 'Ⅳ期', '深部组织损伤', '不可分期'], short: ['Ⅰ期', 'Ⅱ期', 'Ⅲ期', 'Ⅳ期', '深部损伤', '不可分期'],
    about6: ['皮肤完整，发红且指压不褪色', '部分皮层缺失，真皮外露', '全层皮肤缺失，可见脂肪', '肌肉、肌腱或骨外露', '深红、栗色或紫色，损伤在深部', '全层缺失，深度被腐肉或焦痂遮盖'],
    layers: ['真皮', '脂肪', '肌肉', '骨'],
    teachHead: '用自己已分期的照片建立分类器',
    teachLead: '为您在工作中遇到的分期各添加一些照片。每期 5 张即可开始，10～20 张更好。Skin-B 把每张照片转成一组数值，再由一个小型分类器在浏览器里学习。点击照片可以框出创面；没有画框时，使用照片中间部分。',
    add: '添加照片', count: '{n} 张', count1: '1 张', train: '训练分类器', clear: '移除全部照片', open: '打开已保存的分类器',
    need: '请至少为两种分期各添加 3 张照片。', reading: '正在读取第 {i} / {n} 张照片', training: '正在训练',
    trained: '用 {n} 张照片训练，用时 {t} 秒。再用没有见过该照片的分类器逐张检验：{n} 张中判对 {k} 张（{p}%）。',
    opened: '已打开用 {n} 张照片训练的分类器。', badFile: '这个文件不是从本页保存的分类器。', skipped: '红框标出的照片无法打开，没有用于训练。', tooMany: '本页最多处理 300 张照片，超出的没有加入。',
    use: '用它判断分期', save: '保存分类器', saveNote: '保存的文件只有数值，不含照片。', done: '完成', remove: '移除这张照片',
    research: '仅供科研与学术交流，不用于诊断或治疗决策。每一处分期都须由医护人员确认。', mirrors: '其他访问地址：',
    about: `<h2>这是什么</h2>
<p>Skin-B 是用 30,406 张公开的皮肤与创面照片预训练的图像模型，构建过程没有使用任何压力性损伤标注。一个小型分类器把它对创面的描述转换成六种分期之一。</p>
<h3>效果如何</h3>
<p>我们比较了每期只有 5、10 或 20 处已分期创面可供训练时，Skin-B 与通用图像模型的效果。指标为宏 F1，六种分期权重相同，满分为 1。在一家医院的 565 处创面上，Skin-B 平均为 0.60，ImageNet 模型为 0.49；在 863 张公开照片上提升较小，分别为 0.66 和 0.64。</p>
<p>本页的内置分类器用这 1,428 张照片训练。五折交叉验证中，医院创面判对 67%，公开照片判对 77%。</p>
<h3>使用时请注意</h3>
<ul><li>照片不能代替触诊、测量深度和了解病史。</li><li>肤色较深时，发红和紫色改变较难看清。</li><li>用于其他来源的照片时，效果会变差。在公开照片上，只用医院创面训练的分类器宏 F1 为 0.45，用公开照片自身训练时为 0.78（Ⅰ～Ⅳ期）；即使每期只有 5 张同来源的已分期照片，也能达到 0.62。因此本页可以用自己的病例训练分类器。</li></ul>
<h3>隐私</h3>
<p>照片在本设备上打开和分析，不会发送到任何地方。网页只下载一次模型，并保存在浏览器的存储空间中。</p>
<h3>数据与许可</h3>
<p>预训练以 ${L('DINOv2', DINO)}（Apache 2.0）为起点，使用 ${L('SCIN', SCIN)}（SCIN Data Use License）、${L('Fitzpatrick17k', F17K)}（CC BY-NC-SA 3.0）、${L('PAD-UFES-20', PAD)}（CC BY 4.0）、${L('下肢与足部创面图像', LIMB)}（CC BY 4.0）和 ${L('CO2Wounds-V2', CO2)}（CC BY-NC 3.0）。公开的压力性损伤照片来自 ${L('PIID', PIID)}。网页用 ${L('ONNX Runtime Web', ORT)}（MIT）运行模型。</p>
<p>部分数据集不允许商业使用，因此本模型和本网页只能用于非商业科研。</p>
<p>六张示例照片是作者所在医院的创面局部照片，已包含在内置分类器的训练数据中，因此网页对它们的判断不能说明准确率。照片只供试用本网页，请勿复制或转用。</p>
<h3>引用</h3>
<p>介绍本研究的论文正在准备发表。发表之前，请引用本网页。</p>`,
  },
};
