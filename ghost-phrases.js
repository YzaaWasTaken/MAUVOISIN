/* ============================================================
   待机光标短句库  GHOST PHRASES
   ------------------------------------------------------------
   用法：直接在下面任意分类的数组里增删一行即可，保存后刷新页面生效。
   - 每个分类是一个数组，字符串可以是任何语言 / 颜文字 / 短句。
   - 不想用的分类可以留空数组 []，也可以整段删掉。
   - 数组外的键名（en / zh / faces ...）只是分组标签，随便改不影响运行。
   - 待机时每分钟随机抽一条打出来，不会连续抽到同一条。
   ============================================================ */
window.GHOST_PHRASES = {

  // 英语
  en: [
    "Are you there?",
    "I am waiting.",
    "I miss you.",
    "You there?",
    "Still there?",
    "Hello? Anyone?",
    "I am still here.",
    "I waited for you.",
    "Come back soon.",
    "Just one more minute...",
    "Loading... 99%",
    "404: motivation not found",
    "The page is quiet without you.",
    "Move the mouse to wake me.",
    "I am not ignoring you. I am buffering.",
    "Coffee? I can wait.",
    "Do not mind me, just hovering.",
    "It is lonely in the margins.",
    "I saved you a seat.",
    "Someone left the cursor on."
  ],

  // 中文
  zh: [
    "你还在吗？",
    "我在等你。",
    "我想你了。",
    "别走开…",
    "忙啊忙点好。",
    "我还在这儿。",
    "呜呜呜呜呜。",
    "页面好安静。",
    "我一直在这儿。",
    "你醒啦，手术很成功...",
    "等一个人来点我。",
    "土豆天下第一！",
    "风把时间吹慢了。",
    "再等一分钟。",
    "月亮不睡我不睡。",
    "你终于出现了。",
    "燕子你不要走～"
  ],

  // 日语
  ja: [
    "いますか？",
    "待ってるよ。",
    "会いたい。",
    "あなたが恋しいです。",
    "まだここにいるよ。",
    "寂しいな…",
    "また来てね。",
    "ちょっと待って。",
    "画面の向こうに誰かいる？",
    "待ち時間が好き。"
  ],

  // 韩语
  ko: [
    "거기 있어?",
    "기다리고 있어.",
    "보고 싶어.",
    "보고 싶어요.",
    "아직 여기 있어.",
    "빨리 와줘.",
    "너만 기다리는 중.",
    "조용하네..."
  ],

  // 意大利语
  it: [
    "Ci sei?",
    "Ti aspetto.",
    "Mi manchi.",
    "Mi manchi da morire.",
    "Ancora qui.",
    "Torna presto.",
    "Un minuto ancora.",
    "Che silenzio."
  ],

  // 法语
  fr: [
    "Tu es là ?",
    "Je t'attends.",
    "Tu me manques.",
    "Tu me manques, mon cœur.",
    "Toujours là.",
    "Reviens vite.",
    "Encore une minute.",
    "Quel silence."
  ],

  // 西班牙语
  es: [
    "¿Estás ahí?",
    "Te espero.",
    "Te extraño.",
    "Te echo de menos.",
    "Sigo aquí.",
    "Vuelve pronto.",
    "Un minuto más.",
    "Qué silencio."
  ],

  // 德语
  de: [
    "Bist du da?",
    "Ich warte.",
    "Ich vermisse dich.",
    "Noch hier.",
    "Komm bald zurück.",
    "Eine Minute noch."
  ],

  // 葡萄牙语
  pt: [
    "Você está aí?",
    "Estou esperando.",
    "Tenho saudades tuas.",
    "Estou com saudade de você.",
    "Ainda estou aqui."
  ],

  // 俄语
  ru: [
    "Ты там?",
    "Я жду.",
    "Скучаю по тебе.",
    "Я всё ещё здесь.",
    "Возвращайся скорее."
  ],

  // 其他语言
  more: [
    "Ik mis je.",                       // 荷兰语
    "Jag saknar dig.",                  // 瑞典语
    "Seni özledim.",                    // 土耳其语
    "اشتقت إليك",                       // 阿拉伯语
    "मुझे तुम्हारी याद आती है",       // 印地语
    "คิดถึงคุณ",                        // 泰语
    "Nhớ bạn.",                         // 越南语
    "Tęsknię za tobą.",                 // 波兰语
    "Μου λείπεις.",                     // 希腊语
    "Jeg savner dig."                   // 丹麦语
  ],

  // 简易颜文字
  faces: [
    ";)", ";(", ":)", ":(", "^_^", "T_T", "O_O",
    "¯\\_(ツ)_/¯", "(^._.^)ﾉ", ">_<", "<3", "</3",
    "(-_-) zzz", "(╯°□°)╯︵ ┻━┻", "(•_•) ( •_•)>⌐■-■ (⌐■_■)","LOL","XD","QAQ","UWU_zzz",
    "O-o", "ಠ_ಠ", "(¬‿¬)", "(ಥ﹏ಥ)", "(╥﹏╥)"
  ],

  // 日式颜文字
  kaomoji: [
    "(´･ω･`)", "(｡•́︿•̀｡)", "(つ﹏⊂)", "(◕‿◕)",
    "(๑˃ᴗ˂)ﻭ♡", "ฅ^•ﻌ•^ฅ", "(=^･ω･^=)", "(╥﹏╥)",
    "(ಥ﹏ಥ)", "(´;ω;`)", "(ง •̀_•́)ง", "ʕ•ᴥ•ʔ",
    "ヽ(・∀・)ﾉ", "(｡･ω･)ﾉﾞ", "(;´д`)", "(˘ω˘)"
  ],

  // 冷笑话 / 无聊小句子
  jokes: [
    "Why did the chicken cross the road? To get to the other side.",
    "I told my computer I needed a break. It said: I need a bytes too.",
    "I am not lazy. I am in energy-saving mode.",
    "My wifi has commitment issues. It keeps disconnecting.",
    "I would tell you a joke about construction, but I am still working on it.",
    "Yesterday I bought a new calculator. It was a close one.",
    "I am on a seafood diet. I see food and I eat it.",
    "What do you call a fake stone? A sham-rock.",
    "Why do programmers prefer dark mode? Because light attracts bugs.",
    "我今天只想躺平，结果躺出了褶皱。",
    "我的拖延症说：等会儿再治。",
    "我本来想减肥，结果只瘦了钱包。",
    "等一个人，等到页面都黑了。"
  ]
};
