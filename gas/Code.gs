/**
 * Thai_Weekly (泰語學習週報) Google Apps Script 後端中樞
 * 綁定試算表: Thai_Weekly_DB（泰語學習週報資料庫）
 * 試算表 ID: 1DvxPjzNRlTRSMSXr6eaktU2dBQZSS9oWadNfT3_ZUTM
 * 
 * 功能亮點：
 * 1. 結構化資料庫管理 (Issues, Vocab, Sentences, Grammar)
 * 2. 每週六 09:00 時間驅動排程自動呼叫 Gemini API 產出當週教材
 * 3. 獨立一對一發送專屬紫金雜誌風導讀信 (MailApp.sendEmail，0 真人確認卡)
 * 4. 試算表上方專屬工具列選單「🚀 週報自動化控制台」
 */

const SPREADSHEET_ID = "1DvxPjzNRlTRSMSXr6eaktU2dBQZSS9oWadNfT3_ZUTM";

const RECIPIENTS = [
  { name: "Martin", email: "voyager.martin@gmail.com", greeting: "早安 Martin！" },
  { name: "Annie", email: "anniechen0209@gmail.com", greeting: "早安 Annie！" },
  { name: "昌哥", email: "tienzitw@yahoo.com.tw", greeting: "早安 昌哥！" }
];

const THAI_PHONETIC_RULES = `【泰語羅馬拼音（phonetic）逐音節強制校驗規範（🚨 嚴格遵守，杜絕跨音節漏字與聲調幻覺）】：
1. 【音節對齊原則（Syllable-by-Syllable Alignment）】：
   - 生成所有泰文單字、句型、文法例句、詞素拆解與衍生詞之羅馬拼音（phonetic）時，必須嚴格按照泰文字彙的實際發音音節逐一對應，並以連字號 "-" 分隔音節（例如：ผู้-โดย-สาร ➔ phûu-dooi-sǎan）。
   - **嚴禁跳過中間音節、遺漏半母音滑音（如 -oi, -ai, -ao, -ia, -ʉa, -ua）或憑空捏造不存在的子音**（例如嚴禁將 ผู้โดยสาร 錯拼為 phûu-doo-yàan，正確必須為 phûu-dooi-sǎan）。
2. 【聲調符號與子音音組檢核】：
   - 聲調標記（中調無符號、低調 à、降調 â、高調 á、升調 ǎ）必須嚴格依據該音節首子音所屬音組（中音 / 高音 / 低音）、母音長短、聲調符號及尾音清濁進行演算，不可隨意標註。
   - 輸出前必須逐詞校驗，確保泰文原字（thai）與羅馬拼音（phonetic）的音節數量與實際發音高度一致。`;

/**
 * 固定節慶自動應景偵測窗口設定（±4 天內命中優先覆寫出刊主題）
 */
const FIXED_SEASONAL_THEMES = [
  {
    id: "new_year",
    festival_tag: "new_year",
    name: "西洋新年 / 跨年",
    startMonth: 12, startDay: 27,
    endMonth: 1, endDay: 3,
    title: "跨年倒數與新年祝福：泰國跨年文化、煙火倒數與最道地的泰語新年祝賀",
    desc: "迎接全新一年！深入探索泰國昭披耶河煙火倒數（เคานต์ดาวน์）、跨年誦經祈福（สวดมนต์ข้ามปี）文化，並掌握最道地的泰語新年祝賀語與祈福實戰句型。",
    highlights: "跨年倒數（เคานต์ดาวน์）、泰國跨年誦經祈福（สวดมนต์ข้ามปี）、昭披耶河煙火與最道地的泰語新年祝賀語",
    mustIncludeVocab: ["สวัสดีปีใหม่", "เคานต์ดาวน์", "ขอพร", "สวดมนต์ข้ามปี", "พลุ"],
    matchKeywords: ["跨年", "新年", "สวัสดีปีใหม่", "เคานต์ดาวน์"]
  },
  {
    id: "valentines",
    festival_tag: "valentines",
    name: "情人節",
    startMonth: 2, startDay: 10,
    endMonth: 2, endDay: 16,
    title: "泰國情人節文化與浪漫告白實戰：從玫瑰花束、約會餐廳到最道地的泰語甜蜜句型",
    desc: "走進曼谷街頭洋溢粉紅泡泡的情人節氛圍！解析泰國獨特的心型貼紙祝福習俗、花市選花溝通，以及浪漫約會與甜蜜告白的道地泰語實用句型。",
    highlights: "泰國情人節文化（วันวาเลนไทน์）、心型貼紙祝福習俗與浪漫告白實用句型",
    mustIncludeVocab: ["วันวาเลนไทน์", "ดอกกุหลาบ", "บอกรัก", "แฟน"],
    matchKeywords: ["情人節", "วาเลนไทน์", "告白"]
  },
  {
    id: "songkran",
    festival_tag: "songkran",
    name: "宋干節 / 泰式潑水節",
    startMonth: 4, startDay: 10,
    endMonth: 4, endDay: 17,
    title: "宋干節泰式潑水節全攻略：泰國傳統新年浴佛、潑水祝福與返鄉過節文化",
    desc: "迎接泰國最盛大的傳統新年宋干節！除了街頭狂歡潑水，更帶您認識長輩灑水祈福禮（รดน้ำดำหัว）、浴佛傳統、返鄉潮交通與道地新年祝福語。",
    highlights: "泰國傳統新年（วันสงกรานต์）、長輩灑水禮（รดน้ำดำหัว）、潑水祝福與返鄉文化",
    mustIncludeVocab: ["วันสงกรานต์", "เล่นน้ำ", "รดน้ำดำหัว", "สวัสดีปีใหม่ไทย"],
    matchKeywords: ["宋干", "潑水節", "สงกรานต์"]
  },
  {
    id: "mothers_day",
    festival_tag: "mothers_day",
    name: "泰國母親節",
    startMonth: 8, startDay: 8,
    endMonth: 8, endDay: 14,
    title: "泰國母親節暖心特輯：วันแม่แห่งชาติ 茉莉花文化、感恩表達與家庭敬語實戰",
    desc: "每年 8 月 12 日為泰國母親節，全城換上優雅水藍色並以潔白茉莉花表孝心；深入學習感恩致謝、長輩敬語與家庭互動必備泰語。",
    highlights: "泰國母親節（วันแม่แห่งชาติ）、代表花茉莉花（ดอกมะลิ）文化、水藍色代表色與家庭敬語",
    mustIncludeVocab: ["วันแม่แห่งชาติ", "ดอกมะลิ", "กตัญญู", "กราบแม่"],
    matchKeywords: ["母親節", "วันแม่"]
  },
  {
    id: "fathers_day",
    festival_tag: "fathers_day",
    name: "泰國父親節",
    startMonth: 12, startDay: 1,
    endMonth: 12, endDay: 7,
    title: "泰國父親節文化特輯：วันพ่อแห่งชาติ 黃色代表色、美人蕉花語與家庭敬語溝通",
    desc: "每年 12 月 5 日泰國父親節暨國慶日，民眾身穿黃色服飾並獻上美人蕉花致敬；帶您掌握節慶文化底蘊、敬語表達與溫馨祝福句型。",
    highlights: "泰國父親節（วันพ่อแห่งชาติ）、黃色代表色、美人蕉花（ดอกพุทธรักษา）與敬語",
    mustIncludeVocab: ["วันพ่อแห่งชาติ", "ดอกพุทธรักษา", "สีเหลือง", "เคารพ"],
    matchKeywords: ["父親節", "วันพ่อ"]
  },
  {
    id: "christmas",
    festival_tag: "christmas",
    name: "聖誕節",
    startMonth: 12, startDay: 21,
    endMonth: 12, endDay: 26,
    title: "曼谷聖誕燈飾季與節慶寒暄：從 CentralWorld 巨型聖誕樹到交換禮物實用泰語",
    desc: "感受熱帶曼谷最華麗的聖誕燈飾季！直擊 CentralWorld 與 IconSiam 打卡熱點，學會交換禮物、餐廳聚會與最自然的泰語聖誕節慶寒暄。",
    highlights: "曼谷聖誕燈飾季（CentralWorld / IconSiam 巨型聖誕樹）、派對交換禮物與節慶寒暄",
    mustIncludeVocab: ["วันคริสต์มาส", "สุขสันต์วันคริสต์มาส", "ต้นคริสต์มาส", "แลกของขวัญ"],
    matchKeywords: ["聖誕", "คริสต์มาส"]
  }
];

/**
 * 浮動節慶設定（農曆春節 ตรุษจีน、水燈節 ลอยกระทง 等每年日期浮動之節慶）
 * 可按年份彈性填入公曆日期（YYYY-MM-DD）；若 date 留空則該筆略過，預設偵測窗口為 ±4 天。
 */
const MOVABLE_FESTIVALS = {
  2027: [
    {
      id: "chinese_new_year",
      festival_tag: "chinese_new_year",
      name: "農曆春節（ตรุษจีน）",
      // 2027 年預留欄位：可依當年農曆大年初一日期彈性填入或調整（例如 "2027-02-06"）
      date: "2027-02-06",
      windowDays: 4,
      title: "曼谷耀華力路農曆春節特輯：ตรุษจีน 拜年祝賀、紅包文化與中泰新年實用句型",
      desc: "直擊曼谷唐人街耀華力路張燈結綵的春節盛況！學會泰國華人圈道地的新年吉祥話、發紅包（อั่งเปา）禮俗與年菜點餐泰語。",
      highlights: "泰國農曆春節（ตรุษจีน）、耀華力路年節慶典、發紅包（อั่งเปา）與吉祥拜年用語",
      mustIncludeVocab: ["ตรุษจีน", "อั่งเปา", "ซินเจียยู่อี่", "เชิดสิงโต"],
      matchKeywords: ["春節", "過年", "ตรุษจีน"]
    },
    {
      id: "loy_krathong",
      festival_tag: "loy_krathong",
      name: "泰國水燈節（ลอยกระทง）",
      // 2027 年預留欄位：可依當年泰曆十二月十五日滿月日期彈性填入或調整（例如 "2027-11-13"）
      date: "2027-11-13",
      windowDays: 4,
      title: "泰國水燈節浪漫盛典：ลอยกระทง 放水燈祈福、清邁天燈與河畔市集實戰泰語",
      desc: "在滿月之夜走進昭披耶河畔與清邁古城的璀璨燈海！掌握挑選環保水燈、許願祈福與水燈節文化禮儀的必備泰語。",
      highlights: "泰國水燈節（ลอยกระทง）、放水燈謝河神祈福儀式、清邁萬人天燈（ยี่เป็ง）文化",
      mustIncludeVocab: ["ลอยกระทง", "กระทง", "โคมลอย", "ขอขมาพระแม่คงคา"],
      matchKeywords: ["水燈節", "ลอยกระทง"]
    }
  ]
};

/**
 * 順延主題保留佇列：原訂主題因節慶插播而被置換時，保留於此待後續無節慶週次優先排入，避免內容遺失
 */
const DEFERRED_TOPICS = [
  {
    originalCode: "26w52",
    title: "曼谷米其林指南名店預約與點餐：Jay Fai 熱炒與泰式宮廷料理深度品鑑",
    desc: "深入直擊曼谷頂級美食殿堂！從米其林一星傳奇路邊攤 Jay Fai（痣姐熱炒）排隊候位溝通、招牌蟹肉煎蛋點餐細節，到泰式傳統宮廷精緻料理（Royal Thai Cuisine）的經典菜餚術語與餐桌社交禮儀！"
  }
];

/**
 * 安全解析日期輸入（支援 Date 物件或 yyyy-MM-dd 字串）
 */
function parseTargetDate_(targetDate) {
  if (!targetDate) return null;
  if (Object.prototype.toString.call(targetDate) === "[object Date]") {
    return isNaN(targetDate.getTime()) ? null : new Date(targetDate.getFullYear(), targetDate.getMonth(), targetDate.getDate());
  }
  const str = String(targetDate).trim();
  const match = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (match) {
    return new Date(parseInt(match[1], 10), parseInt(match[2], 10) - 1, parseInt(match[3], 10));
  }
  const parsed = new Date(str);
  if (isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

/**
 * 判斷指定月日是否落在起訖窗口內（支援跨年區間，例如 12/27 ～ 1/3）
 */
function isInMonthDayWindow_(month, day, startMonth, startDay, endMonth, endDay) {
  const current = month * 100 + day;
  const start = startMonth * 100 + startDay;
  const end = endMonth * 100 + endDay;
  if (start <= end) {
    return current >= start && current <= end;
  }
  // 跨年區間（如 1227 ～ 103）
  return current >= start || current <= end;
}

/**
 * 節慶主題自動偵測函式
 * 檢查 targetDate 是否落在浮動節慶（MOVABLE_FESTIVALS）或固定節慶窗口（FIXED_SEASONAL_THEMES）內
 * @param {Date|string} targetDate 該週出刊日期（Date 或 yyyy-MM-dd 字串）
 * @return {Object|null} 命中時回傳節慶主題設定物件（含 festival_tag），未命中回傳 null
 */
function getSeasonalThemeOverride(targetDate) {
  const dateObj = parseTargetDate_(targetDate);
  if (!dateObj) return null;

  const year = dateObj.getFullYear();
  const month = dateObj.getMonth() + 1;
  const day = dateObj.getDate();

  // 1. 優先檢查浮動節慶（農曆春節、水燈節等，支援跨年相鄰年份檢查）
  const candidateYears = [year - 1, year, year + 1];
  for (let yIdx = 0; yIdx < candidateYears.length; yIdx++) {
    const list = MOVABLE_FESTIVALS[candidateYears[yIdx]];
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const fest = list[i];
      if (!fest || !fest.date) continue;
      const festDate = parseTargetDate_(fest.date);
      if (!festDate) continue;
      const windowDays = typeof fest.windowDays === "number" ? fest.windowDays : 4;
      const diffDays = Math.abs(Math.round((dateObj.getTime() - festDate.getTime()) / 86400000));
      if (diffDays <= windowDays) {
        return {
          id: fest.id,
          festival_tag: fest.festival_tag || fest.id,
          name: fest.name,
          title: fest.title,
          desc: fest.desc,
          highlights: fest.highlights,
          mustIncludeVocab: fest.mustIncludeVocab || [],
          matchKeywords: fest.matchKeywords || [fest.name],
          source: "movable"
        };
      }
    }
  }

  // 2. 檢查固定節慶窗口
  for (let i = 0; i < FIXED_SEASONAL_THEMES.length; i++) {
    const fest = FIXED_SEASONAL_THEMES[i];
    if (isInMonthDayWindow_(month, day, fest.startMonth, fest.startDay, fest.endMonth, fest.endDay)) {
      return {
        id: fest.id,
        festival_tag: fest.festival_tag || fest.id,
        name: fest.name,
        title: fest.title,
        desc: fest.desc,
        highlights: fest.highlights,
        mustIncludeVocab: fest.mustIncludeVocab || [],
        matchKeywords: fest.matchKeywords || [fest.name],
        source: "fixed"
      };
    }
  }

  return null;
}

/**
 * 依據主題文字反查是否已明確指定某固定/浮動節慶（避免如 26w52 已指定跨年卻在 12/26 被聖誕節覆寫）
 */
function findSeasonalThemeByTitle_(title) {
  const text = String(title || "");
  if (!text) return null;
  for (let i = 0; i < FIXED_SEASONAL_THEMES.length; i++) {
    const fest = FIXED_SEASONAL_THEMES[i];
    const keywords = fest.matchKeywords || [fest.name];
    for (let k = 0; k < keywords.length; k++) {
      if (text.indexOf(keywords[k]) !== -1) {
        return {
          id: fest.id,
          festival_tag: fest.festival_tag || fest.id,
          name: fest.name,
          title: fest.title,
          desc: fest.desc,
          highlights: fest.highlights,
          mustIncludeVocab: fest.mustIncludeVocab || [],
          matchKeywords: keywords,
          source: "explicit_title"
        };
      }
    }
  }
  return null;
}

/**
 * 確保 Issues 工作表具備選填欄位 festival_tag（預設第 17 欄 / Q 欄），並回傳 1-based 欄位索引
 */
function ensureFestivalTagColumn_(sheetIssues) {
  const lastCol = Math.max(sheetIssues.getLastColumn(), 16);
  const headers = sheetIssues.getRange(1, 1, 1, lastCol).getValues()[0];
  for (let c = 0; c < headers.length; c++) {
    if (String(headers[c] || "").trim().toLowerCase() === "festival_tag") {
      return c + 1;
    }
  }
  const newCol = Math.max(17, lastCol + 1);
  sheetIssues.getRange(1, newCol).setValue("festival_tag");
  return newCol;
}

/**
 * 查詢 Issues 分頁中擁有相同 festival_tag 的歷史已發布期數（供歷年螺旋深化防重複使用）
 * @param {Array<Array>} issuesData Issues 工作表完整二維陣列（含標頭列）
 * @param {number} festivalColIdx festival_tag 之 0-based 欄位索引
 * @param {string} festivalTag 目標節慶代碼（如 "new_year", "songkran"）
 * @param {number} excludeRowIndex 欲排除的 1-based 列號（通常為當期 upcomingRowIndex）
 * @param {Array<string>} matchKeywords 備援關鍵字（相容尚未補標 festival_tag 之早期歷史期數）
 * @return {Array<Object>} 歷年同節慶期數清單 [{ code, year, publish_date, title, summary }]
 */
function getPastFestivalIssues_(issuesData, festivalColIdx, festivalTag, excludeRowIndex, matchKeywords) {
  if (!Array.isArray(issuesData) || !festivalTag) return [];
  const normalizedTarget = String(festivalTag).trim().toLowerCase();
  const keywords = Array.isArray(matchKeywords) ? matchKeywords : [];
  const results = [];

  for (let i = 1; i < issuesData.length; i++) {
    if (i + 1 === excludeRowIndex) continue;
    const row = issuesData[i];
    const status = String(row[4] || "").trim().toLowerCase();
    if (status !== "published") continue;

    const rowTag = festivalColIdx >= 0 && row.length > festivalColIdx
      ? String(row[festivalColIdx] || "").trim().toLowerCase()
      : "";
    const title = String(row[5] || "").trim();
    const summary = [String(row[6] || "").trim(), String(row[7] || "").trim()].filter(Boolean).join(" ")
      || String(row[9] || "").trim();

    const matchedByTag = rowTag === normalizedTarget;
    const matchedByLegacyTitle = !rowTag && title && keywords.some(kw => title.indexOf(kw) !== -1);

    if (matchedByTag || matchedByLegacyTitle) {
      results.push({
        code: String(row[0] || "").trim(),
        year: String(row[1] || "").trim(),
        publish_date: String(row[3] || "").trim(),
        title: title,
        summary: summary
      });
    }
  }
  return results;
}

/**
 * 動態推算下一週的期數代碼、年份、週數與出刊日期（支援跨年從 26w52 ➔ 27w01）
 */
function computeNextIssueMeta_(currentCode, currentDate) {
  const codeMatch = String(currentCode || "").trim().match(/^(\d{2})w(\d{1,2})$/i);
  const currentYearShort = codeMatch ? parseInt(codeMatch[1], 10) : 26;
  const currentWeekNum = codeMatch ? parseInt(codeMatch[2], 10) : 52;

  let nextDateObj = parseTargetDate_(currentDate);
  let nextDateStr = "";
  let nextYearFull = 2000 + currentYearShort;
  let nextWeekNum = currentWeekNum + 1;

  if (nextDateObj) {
    nextDateObj.setDate(nextDateObj.getDate() + 7);
    const y = nextDateObj.getFullYear();
    const m = ("0" + (nextDateObj.getMonth() + 1)).slice(-2);
    const d = ("0" + nextDateObj.getDate()).slice(-2);
    nextDateStr = y + "-" + m + "-" + d;
    if (y > nextYearFull) {
      nextYearFull = y;
      nextWeekNum = 1;
    } else if (nextWeekNum > 52) {
      nextYearFull = nextYearFull + 1;
      nextWeekNum = 1;
    }
  } else {
    if (nextWeekNum > 52) {
      nextYearFull = nextYearFull + 1;
      nextWeekNum = 1;
    }
    nextDateStr = nextYearFull + "-01-02";
  }

  const nextYearShort = String(nextYearFull).slice(-2);
  const weekPadded = nextWeekNum < 10 ? ("0" + nextWeekNum) : String(nextWeekNum);
  return {
    code: nextYearShort + "w" + weekPadded,
    year: String(nextYearFull),
    week: String(nextWeekNum),
    date: nextDateStr
  };
}

/**
 * 讀取尚未出刊的順延主題（合併 ScriptProperties 與 DEFERRED_TOPICS，並過濾已出刊標題）
 */
function getNextDeferredTopic_(pastTitles) {
  const pastJoined = Array.isArray(pastTitles) ? pastTitles.join("\n") : "";
  const candidates = [];

  try {
    const raw = PropertiesService.getScriptProperties().getProperty("DEFERRED_TOPIC_QUEUE");
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        parsed.forEach(item => {
          if (item && item.title) candidates.push(item);
        });
      }
    }
  } catch (e) {
    Logger.log("讀取 DEFERRED_TOPIC_QUEUE 略過: " + e);
  }

  DEFERRED_TOPICS.forEach(item => {
    if (item && item.title && !candidates.some(c => c.title === item.title)) {
      candidates.push(item);
    }
  });

  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i];
    if (pastJoined.indexOf(item.title) === -1) {
      return item;
    }
  }
  return null;
}

/**
 * 將被節慶覆寫的原訂主題保存至 ScriptProperties 順延佇列（避免重複寫入）
 */
function saveDeferredTopic_(topic) {
  if (!topic || !topic.title) return;
  try {
    const props = PropertiesService.getScriptProperties();
    const raw = props.getProperty("DEFERRED_TOPIC_QUEUE");
    let queue = [];
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) queue = parsed;
    }
    if (!queue.some(item => item && item.title === topic.title)) {
      queue.push({
        originalCode: topic.originalCode || "",
        title: topic.title,
        desc: topic.desc || ""
      });
      props.setProperty("DEFERRED_TOPIC_QUEUE", JSON.stringify(queue));
    }
  } catch (e) {
    Logger.log("保存順延主題至 DEFERRED_TOPIC_QUEUE 失敗: " + e);
  }
}

/**
 * 試算表開啟時自動建立頂部自訂控制台選單
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("🚀 週報自動化控制台")
    .addItem("▶️ 立即手動執行出刊與寄信", "weeklyAutoPublish")
    .addItem("📧 立即補寄 26w43 給 Annie 與 昌哥", "resend26w43ToAnnieAndChang")
    .addSeparator()
    .addItem("⏰ 設定每週六 09:00 自動出刊排程", "setupWeeklyTrigger")
    .addItem("🧹 一鍵清理現有備忘重複前綴", "cleanExistingMemos")
    .addItem("🧩 自動補齊歷史單字說文解字 (Auto-Backfill)", "menuBackfillAnatomy")
    .addItem("🎆 更新 26w52 預告為跨年新年特輯（保留 Jay Fai 順延）", "updateUpcomingIssue26w52")
    .addItem("🎨 更新 26w48 預告主題為文創市集（防重版）", "updateUpcomingIssue26w48")
    .addItem("🔧 修正預告期數週數與日期 (26w47)", "fixUpcomingAndWeekIssue")
    .addItem("🔤 修正資料庫 ผู้โดยสาร 音標錯誤", "fixPhoneticPhuuDooiSaan")
    .addItem("🔑 寫入/更新 GEMINI_API_KEY 至指令碼屬性", "setScriptProperties")
    .addToUi();
}

/**
 * 寫入 GEMINI_API_KEY 至指令碼屬性 (Script Properties)
 * 支援試算表彈窗輸入，亦支援程式化參數傳入
 */
function setScriptProperties(customKey) {
  let key = customKey;
  if (!key && SpreadsheetApp.getUi) {
    try {
      const ui = SpreadsheetApp.getUi();
      const resp = ui.prompt("設定 Gemini API Key", "請貼上您的全新 GEMINI_API_KEY：", ui.ButtonSet.OK_CANCEL);
      if (resp.getSelectedButton() === ui.Button.OK) {
        key = resp.getResponseText().trim();
      } else {
        return { status: "cancelled", msg: "使用者取消輸入" };
      }
    } catch (e) {
      Logger.log("非 UI 執行環境: " + e);
    }
  }

  if (!key) {
    const errorMsg = "未提供金鑰，無法設定！";
    if (SpreadsheetApp.getUi) {
      try { SpreadsheetApp.getUi().alert("錯誤", errorMsg, SpreadsheetApp.getUi().ButtonSet.OK); } catch(e){}
    }
    return { status: "error", msg: errorMsg };
  }

  PropertiesService.getScriptProperties().setProperty("GEMINI_API_KEY", key);
  Logger.log("GEMINI_API_KEY 已成功儲存至 Script Properties！");
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert("設定成功", "GEMINI_API_KEY 已成功寫入 Apps Script 指令碼屬性！", SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {}
  }
  return { status: "success", msg: "GEMINI_API_KEY 已成功儲存至 Script Properties" };
}

function getApiKey() {
  const prop = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
  if (!prop) {
    throw new Error("尚未設定 GEMINI_API_KEY！請透過試算表上方選單「🚀 週報自動化控制台 ➔ 🔑 寫入/更新 GEMINI_API_KEY」輸入金鑰。");
  }
  return prop;
}

function doGet(e) {
  if (e && e.parameter) {
    if (e.parameter.action === "analyze_word" && e.parameter.word) {
      const res = analyzeSingleWord(e.parameter.word);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.clean === "1") {
      const res = cleanExistingMemos();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "update_26w52") {
      const res = updateUpcomingIssue26w52();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "check_seasonal") {
      const res = getSeasonalThemeOverride(e.parameter.date || new Date());
      return ContentService.createTextOutput(JSON.stringify({ status: "ok", date: e.parameter.date || "today", override: res })).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "update_26w48" || e.parameter.action === "update_upcoming") {
      const res = updateUpcomingIssue26w48();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "fix_upcoming") {
      const res = fixUpcomingAndWeekIssue();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
    if (e.parameter.action === "fix_phonetic") {
      const res = fixPhoneticPhuuDooiSaan();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    }
  }
  const prop = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
  return ContentService.createTextOutput(JSON.stringify({
    status: "ok",
    spreadsheet_id: SPREADSHEET_ID,
    has_script_property: Boolean(prop),
    timestamp: new Date().toISOString()
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const postData = JSON.parse(e.postData.contents);
    const action = postData.action;

    if (action === "analyze_word") {
      const res = analyzeSingleWord(postData.word);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "update_26w52") {
      const res = updateUpcomingIssue26w52();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "check_seasonal") {
      const res = getSeasonalThemeOverride(postData.date || new Date());
      return ContentService.createTextOutput(JSON.stringify({ status: "ok", date: postData.date || "today", override: res })).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "clean_memos") {
      const res = cleanExistingMemos();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "fix_phonetic") {
      const res = fixPhoneticPhuuDooiSaan();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);

    } else if (action === "init_vocab_anatomy" || action === "backfill_anatomy") {
      const res = backfillAnatomyForIssue(postData.issue_code);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "publish_weekly") {
      const res = weeklyAutoPublish();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "resend_26w43") {
      const res = resend26w43ToAnnieAndChang();
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "setup_trigger") {
      setupWeeklyTrigger();
      return ContentService.createTextOutput(JSON.stringify({ status: "success", msg: "Trigger created for Saturday 09:00" })).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "check_key") {
      const prop = PropertiesService.getScriptProperties().getProperty("GEMINI_API_KEY");
      return ContentService.createTextOutput(JSON.stringify({
        has_script_property: Boolean(prop),
        key_masked: prop ? (prop.slice(0, 6) + "..." + prop.slice(-4)) : null
      })).setMimeType(ContentService.MimeType.JSON);
    } else if (action === "set_key") {
      const keyToSet = postData.key;
      const res = setScriptProperties(keyToSet);
      return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
    } else {
      return ContentService.createTextOutput(JSON.stringify({ status: "error", msg: "Unknown action" })).setMimeType(ContentService.MimeType.JSON);
    }
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", error: err.toString() })).setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * 立即補寄 26w43 給 Annie 與 昌哥 (Martin 本人已收到)
 */
function resend26w43ToAnnieAndChang() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetIssues = ss.getSheetByName("Issues");
  const data = sheetIssues.getDataRange().getValues();

  let targetRow = null;
  for (let i = 1; i < data.length; i++) {
    if (data[i][0] === "26w43") {
      targetRow = data[i];
      break;
    }
  }

  if (!targetRow) {
    const msg = "試算表中找不到 26w43 期數資料！";
    Logger.log(msg);
    if (SpreadsheetApp.getUi) {
      try { SpreadsheetApp.getUi().alert("錯誤", msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch(e){}
    }
    return { status: "error", msg: msg };
  }

  const issueInfo = {
    issue_code: "26w43",
    title: targetRow[5],
    subtitle_1: targetRow[6],
    subtitle_2: targetRow[7],
    publish_date: targetRow[3],
    email_subject: "【泰語學習週報】VOL. 26w43 ｜ 微笑之國的款待密碼：從星級飯店 Check-in 到「ใจเย็นๆ」的高情商溝通藝術",
    email_intro_html: targetRow[14],
    email_highlights_html: targetRow[15]
  };

  const targetList = [
    { name: "Annie", email: "anniechen0209@gmail.com", greeting: "早安 Annie！" },
    { name: "昌哥", email: "tienzitw@yahoo.com.tw", greeting: "早安 昌哥！" }
  ];

  const sent = [];
  targetList.forEach(r => {
    sendPersonalizedEmail(r, issueInfo);
    sent.push(r.email);
  });

  const successMsg = "成功補寄 26w43 導讀信至:\n" + sent.join("\n");
  Logger.log(successMsg);
  try {
    SpreadsheetApp.getUi().alert("補寄成功", successMsg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {}

  return { status: "success", sent_to: sent };
}

/**
 * 發送一對一專屬信件 (使用 MailApp，無額度阻礙)
 */
function sendPersonalizedEmail(recipient, issueInfo) {
  const htmlBody = buildEmailHtml(recipient.name, issueInfo);
  MailApp.sendEmail({
    to: recipient.email,
    subject: issueInfo.email_subject,
    htmlBody: htmlBody,
    name: "Thai Weekly (泰語學習週報)"
  });
  Logger.log("已寄送給: " + recipient.name + " <" + recipient.email + ">");
}

/**
 * 組裝皇室紫金 HTML 電子報
 */
function buildEmailHtml(recipientName, issueInfo) {
  const lessonUrl = "https://voyagermartin.github.io/Thai_Weekly/lesson.html?issue=" + issueInfo.issue_code;
  
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #0d0814; color: #f8fafc; margin: 0; padding: 24px; }
  .email-container { max-width: 640px; margin: 0 auto; background: #170f24; border: 1px solid #443063; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
  .header { background: linear-gradient(135deg, #231738 0%, #3b1d61 100%); padding: 32px 28px; border-bottom: 2px solid #f59e0b; }
  .tag { display: inline-block; background: rgba(245, 158, 11, 0.2); color: #fde68a; border: 1px solid #f59e0b; padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 700; letter-spacing: 0.5px; margin-bottom: 12px; }
  .title { color: #ffffff; font-size: 24px; font-weight: 800; margin: 0 0 8px 0; line-height: 1.35; }
  .subtitle { color: #cbd5e1; font-size: 15px; margin: 0; line-height: 1.6; }
  .content { padding: 28px; }
  .greeting { font-size: 17px; font-weight: 700; color: #fde68a; margin-bottom: 16px; }
  .intro-text { font-size: 15.5px; line-height: 1.8; color: #e2e8f0; margin-bottom: 24px; }
  .highlight-card { background: #231738; border: 1px solid #443063; border-left: 4px solid #f59e0b; border-radius: 10px; padding: 18px 20px; margin-bottom: 24px; }
  .highlight-title { font-size: 16px; font-weight: 700; color: #fde047; margin-bottom: 12px; }
  .highlight-item { font-size: 14.5px; line-height: 1.7; color: #cbd5e1; margin-bottom: 10px; }
  .btn-wrapper { text-align: center; margin: 32px 0 24px 0; }
  .btn-cta { display: inline-block; background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%); color: #0d0814 !important; font-size: 16px; font-weight: 800; text-decoration: none; padding: 14px 32px; border-radius: 30px; box-shadow: 0 4px 18px rgba(245, 158, 11, 0.35); }
  .footer { background: #0f0a18; padding: 20px 28px; text-align: center; border-top: 1px solid #231738; font-size: 13px; color: #a78bfa; line-height: 1.6; }
  .footer a { color: #fde68a; text-decoration: none; }
</style>
</head>
<body>
<div class="email-container">
  <div class="header">
    <div class="tag">VOL. ${issueInfo.issue_code} ｜ 泰國皇室紫金特輯</div>
    <h1 class="title">${issueInfo.title}</h1>
    <p class="subtitle">${issueInfo.subtitle_1} ${issueInfo.subtitle_2}</p>
  </div>
  
  <div class="content">
    <div class="greeting">早安 ${recipientName}！</div>
    
    <div class="intro-text">
      ${issueInfo.email_intro_html}
    </div>

    <div class="highlight-card">
      <div class="highlight-title">✨ 本期三大核心專欄亮點</div>
      ${issueInfo.email_highlights_html}
    </div>

    <div class="btn-wrapper">
      <a href="${lessonUrl}" class="btn-cta">
        👉 點此前往 ${issueInfo.issue_code} 線上數位雜誌特輯
      </a>
      <div style="font-size: 13px; color: #a78bfa; margin-top: 10px;">
        💡 支援網頁原地 1.0x / 0.75x 雙引擎語音播放、文化單字發音與卡片遮蔽記憶測驗
      </div>
    </div>
  </div>

  <div class="footer">
    泰語學習週報｜全期索引門戶：<a href="https://voyagermartin.github.io/Thai_Weekly/index.html">voyagermartin.github.io/Thai_Weekly</a><br>
    由 Google Apps Script 全自動排程出刊 ｜ 敬祝閱讀愉快，週末充實順遂！
  </div>
</div>
</body>
</html>`;
}

/**
 * 設定每週六 09:00 自動執行的觸發器
 */
function setupWeeklyTrigger() {
  const triggers = ScriptApp.getProjectTriggers();
  triggers.forEach(t => {
    if (t.getHandlerFunction() === "weeklyAutoPublish") {
      ScriptApp.deleteTrigger(t);
    }
  });

  ScriptApp.newTrigger("weeklyAutoPublish")
    .timeBased()
    .onWeekDay(ScriptApp.WeekDay.SATURDAY)
    .atHour(9)
    .inTimezone("Asia/Taipei")
    .create();

  const msg = "每週六 09:00 排程觸發器設定完成！";
  Logger.log(msg);
  try {
    SpreadsheetApp.getUi().alert("排程設定", msg, SpreadsheetApp.getUi().ButtonSet.OK);
  } catch (e) {}
}

/**
 * 每週六 09:00 全自動出刊中樞
 */
function weeklyAutoPublish() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheetIssues = ss.getSheetByName("Issues");
  const festivalCol = ensureFestivalTagColumn_(sheetIssues);
  const festivalColIdx = festivalCol - 1;
  const data = sheetIssues.getDataRange().getValues();

  // 尋找 upcoming 期數
  let upcomingRowIndex = -1;
  let upcomingIssue = null;
  for (let i = 1; i < data.length; i++) {
    if (data[i][4] === "upcoming") {
      upcomingRowIndex = i + 1;
      upcomingIssue = {
        code: data[i][0],
        date: data[i][3],
        title: data[i][5],
        desc: data[i][6] + " " + data[i][7],
        festival_tag: (data[i].length > festivalColIdx) ? String(data[i][festivalColIdx] || "").trim() : ""
      };
      break;
    }
  }

  if (!upcomingIssue) {
    Logger.log("無 upcoming 期數，自動跳過出刊。");
    return { status: "skipped", msg: "No upcoming issue found" };
  }

  Logger.log("開始編纂當週教材: " + upcomingIssue.code + " " + upcomingIssue.title);

  // 蒐集歷史已發行期數標題，供 Gemini 下期預告避重與節慶防重檢查
  const pastTitles = [];
  let lastPublishedTitle = "";
  for (let i = 1; i < data.length; i++) {
    const rowStatus = String(data[i][4] || "").trim();
    const rowTitle = String(data[i][5] || "").trim();
    if (rowTitle && i + 1 !== upcomingRowIndex) {
      pastTitles.push("VOL. " + data[i][0] + ": " + rowTitle);
      if (rowStatus === "published") {
        lastPublishedTitle = rowTitle;
      }
    }
  }

  // 節慶主題自動偵測（於呼叫 Gemini API 前優先判定）
  const explicitSeasonal = findSeasonalThemeByTitle_(upcomingIssue.title);
  const detectedSeasonal = getSeasonalThemeOverride(upcomingIssue.date);
  let seasonalOverride = null;

  if (explicitSeasonal) {
    // 若該期已明確人工指定為特定節慶（如 26w52 跨年特輯），直接沿用該節慶文化與必學詞彙設定
    seasonalOverride = explicitSeasonal;
    Logger.log("沿用已指定之節慶主題: " + seasonalOverride.name + " (" + upcomingIssue.code + ")");
  } else if (detectedSeasonal) {
    const alreadyCoveredLastWeek = (detectedSeasonal.matchKeywords || []).some(
      kw => lastPublishedTitle.indexOf(kw) !== -1
    );
    if (alreadyCoveredLastWeek) {
      Logger.log("上一期已發布同節慶主題（" + detectedSeasonal.name + "），本期維持原訂主題佇列: " + upcomingIssue.title);
    } else {
      // 將原訂非節慶主題保存至順延佇列，避免內容遺失
      if (upcomingIssue.title) {
        saveDeferredTopic_({
          originalCode: upcomingIssue.code,
          title: upcomingIssue.title,
          desc: upcomingIssue.desc
        });
      }
      seasonalOverride = detectedSeasonal;
      upcomingIssue.title = detectedSeasonal.title;
      upcomingIssue.desc = detectedSeasonal.desc;
      Logger.log("🎉 命中節慶窗口 [" + detectedSeasonal.name + "]，自動切換本期主題為: " + upcomingIssue.title);
    }
  }

  // 判定本期最終 festival_tag，並查詢歷年同節慶已出刊清單（供螺旋深化防重複）
  const activeFestivalTag = seasonalOverride
    ? (seasonalOverride.festival_tag || seasonalOverride.id)
    : (upcomingIssue.festival_tag || "");
  const pastFestivalIssues = activeFestivalTag
    ? getPastFestivalIssues_(
        data,
        festivalColIdx,
        activeFestivalTag,
        upcomingRowIndex,
        seasonalOverride ? seasonalOverride.matchKeywords : []
      )
    : [];
  if (pastFestivalIssues.length > 0) {
    Logger.log("偵測到 " + pastFestivalIssues.length + " 筆歷年同節慶紀錄（" + activeFestivalTag + "），啟動螺旋深化 Prompt");
  }

  // 蒐集歷史已發布核心單字，避免產生重複詞彙
  const pastVocabsSet = new Set();
  const sheetVocab = ss.getSheetByName("Vocab");
  if (sheetVocab) {
    const vocabData = sheetVocab.getDataRange().getValues();
    for (let i = 1; i < vocabData.length; i++) {
      const thaiWord = String(vocabData[i][2] || "").trim();
      if (thaiWord) {
        pastVocabsSet.add(thaiWord);
      }
    }
  }
  const pastVocabs = Array.from(pastVocabsSet);

  // 呼叫 Gemini API 產出教材 JSON（注入節慶覆寫設定、歷年同節慶深化清單、歷史主題與單字防重清單）
  const generated = callGeminiGenerate(upcomingIssue, pastTitles, pastVocabs, seasonalOverride, pastFestivalIssues);

  // 1. 更新 Issues 表該列為 published（同步寫入 festival_tag）
  sheetIssues.getRange(upcomingRowIndex, 5).setValue("published");
  sheetIssues.getRange(upcomingRowIndex, 6).setValue(generated.issue_title);
  sheetIssues.getRange(upcomingRowIndex, 7).setValue(generated.subtitle_part_1);
  sheetIssues.getRange(upcomingRowIndex, 8).setValue(generated.subtitle_part_2);
  sheetIssues.getRange(upcomingRowIndex, 9).setValue(generated.read_time_minutes + " 分鐘");
  sheetIssues.getRange(upcomingRowIndex, 10).setValue(generated.highlights_summary);
  sheetIssues.getRange(upcomingRowIndex, 11).setValue(generated.culture.title);
  sheetIssues.getRange(upcomingRowIndex, 12).setValue(generated.culture.paragraphs.map(p => "<p>" + p + "</p>").join("\n"));
  let cleanCallout = (generated.culture.callout || "").trim();
  cleanCallout = cleanCallout.replace(/^(<b>)?\s*💡?\s*線控經理實務備忘[（(][^）)]*[）)][:：]?\s*(<\/b>)?\s*(<br\s*\/?>)?/i, "").trim();
  sheetIssues.getRange(upcomingRowIndex, 13).setValue(cleanCallout);
  sheetIssues.getRange(upcomingRowIndex, 14).setValue(generated.email.subject_line);
  sheetIssues.getRange(upcomingRowIndex, 15).setValue(generated.email.intro_text);
  sheetIssues.getRange(upcomingRowIndex, 16).setValue(generated.email.highlights.map(h => '<div class="highlight-item">' + h + '</div>').join("\n"));
  sheetIssues.getRange(upcomingRowIndex, festivalCol).setValue(activeFestivalTag);

  // 2. 寫入 Vocab (Core + Culture，擴充欄位 F: breakdown_json 與 G: extensions_json)
  if (sheetVocab && !sheetVocab.getRange(1, 6).getValue()) {
    sheetVocab.getRange(1, 6, 1, 2).setValues([["breakdown_json", "extensions_json"]]);
  }
  const vocabRows = [];
  generated.vocab.forEach(v => {
    const breakdownStr = (Array.isArray(v.breakdown) && v.breakdown.length > 0) ? JSON.stringify(v.breakdown) : "";
    const extensionsStr = (Array.isArray(v.extensions) && v.extensions.length > 0) ? JSON.stringify(v.extensions) : "";
    vocabRows.push([
      upcomingIssue.code,
      "core",
      v.thai,
      v.phonetic,
      v.pos + " " + v.meaning,
      breakdownStr,
      extensionsStr
    ]);
  });
  generated.culture.vocab_items.forEach(cv => {
    vocabRows.push([
      upcomingIssue.code,
      "culture",
      cv.thai,
      cv.phonetic,
      cv.meaning,
      "",
      ""
    ]);
  });
  sheetVocab.getRange(sheetVocab.getLastRow() + 1, 1, vocabRows.length, 7).setValues(vocabRows);

  // 3. 寫入 Sentences
  const sheetSentences = ss.getSheetByName("Sentences");
  const sentenceRows = [];
  generated.sentences.forEach((s, idx) => {
    sentenceRows.push([upcomingIssue.code, idx + 1, s.thai, s.phonetic, s.meaning]);
  });
  sheetSentences.getRange(sheetSentences.getLastRow() + 1, 1, sentenceRows.length, 5).setValues(sentenceRows);

  // 4. 寫入 Grammar
  const sheetGrammar = ss.getSheetByName("Grammar");
  const grammarRows = [];
  generated.grammar.forEach((g, idx) => {
    grammarRows.push([upcomingIssue.code, idx + 1, g.title, g.explanation, JSON.stringify(g.examples)]);
  });
  sheetGrammar.getRange(sheetGrammar.getLastRow() + 1, 1, grammarRows.length, 5).setValues(grammarRows);

  // 5. 新增下下一期 upcoming 列（自動支援跨年期數、下期節慶偵測與順延主題優先回補）
  if (generated.next_issue) {
    const nextMeta = computeNextIssueMeta_(upcomingIssue.code, upcomingIssue.date);
    const nextCode = nextMeta.code;
    const nextYear = nextMeta.year;
    const nextWeek = nextMeta.week;
    const nextDate = nextMeta.date || generated.next_issue.date;

    const allTitlesAfterPublish = pastTitles.concat(["VOL. " + upcomingIssue.code + ": " + generated.issue_title]);
    const nextSeasonalCandidate = getSeasonalThemeOverride(nextDate);
    const isSameFestivalAsCurrent = Boolean(
      nextSeasonalCandidate && activeFestivalTag && (nextSeasonalCandidate.festival_tag || nextSeasonalCandidate.id) === activeFestivalTag
    );

    let nextTitle = generated.next_issue.title;
    let nextDesc = generated.next_issue.desc;
    let nextFestivalTag = "";

    if (nextSeasonalCandidate && !isSameFestivalAsCurrent) {
      nextTitle = nextSeasonalCandidate.title;
      nextDesc = nextSeasonalCandidate.desc;
      nextFestivalTag = nextSeasonalCandidate.festival_tag || nextSeasonalCandidate.id;
      Logger.log("下期預告（" + nextCode + "）自動排入節慶特輯: " + nextSeasonalCandidate.name);
    } else {
      const deferredTopic = getNextDeferredTopic_(allTitlesAfterPublish);
      if (deferredTopic) {
        nextTitle = deferredTopic.title;
        nextDesc = deferredTopic.desc;
        Logger.log("下期預告（" + nextCode + "）自動回補順延主題: " + nextTitle);
      }
    }

    const nextRow = [
      nextCode,
      nextYear,
      nextWeek,
      nextDate,
      "upcoming",
      nextTitle,
      nextDesc,
      "", "約 10 分鐘", "", "", "", "", "", "", ""
    ];
    while (nextRow.length < festivalCol) {
      nextRow.push("");
    }
    nextRow[festivalCol - 1] = nextFestivalTag;
    sheetIssues.appendRow(nextRow);
  }

  // 6. 寄發專屬問候信
  const issueInfo = {
    issue_code: upcomingIssue.code,
    title: generated.issue_title,
    subtitle_1: generated.subtitle_part_1,
    subtitle_2: generated.subtitle_part_2,
    email_subject: generated.email.subject_line,
    email_intro_html: generated.email.intro_text,
    email_highlights_html: generated.email.highlights.map(h => '<div class="highlight-item">' + h + '</div>').join("\n")
  };

  RECIPIENTS.forEach(r => {
    sendPersonalizedEmail(r, issueInfo);
  });

  return {
    status: "success",
    published: upcomingIssue.code,
    festival_tag: activeFestivalTag || null,
    seasonal_override: seasonalOverride ? seasonalOverride.name : null,
    past_festival_count: pastFestivalIssues.length
  };
}

/**
 * 呼叫 Gemini API 產出教材 JSON
 */
function callGeminiGenerate(upcomingIssue, pastTitles, pastVocabs, seasonalOverride, pastFestivalIssues) {
  const apiKey = getApiKey();
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  
  // 動態推算下週預告之期數與出刊日期（支援跨年從 26w52 ➔ 27w01）
  const nextMeta = computeNextIssueMeta_(upcomingIssue.code, upcomingIssue.date);
  const nextCode = nextMeta.code;
  const nextYear = nextMeta.year;
  const nextWeekNum = nextMeta.week;
  const nextDate = nextMeta.date;
  
  const pastTitlesText = (Array.isArray(pastTitles) && pastTitles.length > 0)
    ? pastTitles.slice(-10).join("\n")
    : "無歷史資料";
  
  const pastVocabsText = (Array.isArray(pastVocabs) && pastVocabs.length > 0)
    ? pastVocabs.join(", ")
    : "無歷史資料";

  const pastFestivalBlock = (Array.isArray(pastFestivalIssues) && pastFestivalIssues.length > 0)
    ? `
【🌀 歷年同節慶螺旋深化與防重複指令（最高重要級）】：
以下為往年同一節慶已出刊過的主題，今年請避開重複的基礎介紹，改從更深入的文化視角、地方差異、歷史典故或進階實戰對話切入，呈現螺旋式深化內容：
${pastFestivalIssues.map(item => `- VOL. ${item.code}${item.year ? " (" + item.year + ")" : ""}: ${item.title}${item.summary ? "｜摘要：" + item.summary : ""}`).join("\n")}
`
    : "";

  const seasonalPromptBlock = seasonalOverride
    ? `
【🎉 節慶應景特輯優先指令（Seasonal Theme Override - 最高優先級）】：
- 本期適逢「${seasonalOverride.name}」（標籤：${seasonalOverride.festival_tag || seasonalOverride.id}），請以「${seasonalOverride.title}」為核心軸線編寫整期教材。
- 【必涵蓋文化亮點】：${seasonalOverride.highlights}
- 【建議優先融入之應景必學泰語詞彙與祝福表達】：${(seasonalOverride.mustIncludeVocab || []).join("、")}（若其中個別詞彙已出現於下方歷史單字黑名單，請避開重複並改選同節慶之延伸實用表達或放入情境句型與文化專欄）。
- 對話句型、文法例句與文化漫談皆須緊扣「${seasonalOverride.name}」的真實泰國在地氛圍與實務情境。
${pastFestivalBlock}`
    : pastFestivalBlock;

  const prompt = `
你是一位深諳泰語教學法與觀光文化底蘊的頂級泰語教育專家，請為「Thai_Weekly（泰語學習週報）」編纂本期（VOL. ${upcomingIssue.code}）的完整教材內容。
【本期主題】：${upcomingIssue.title}
【主題簡介】：${upcomingIssue.desc}
【下期預告目標】：預告期數必須為 "${nextCode}"（${nextYear} 第 ${nextWeekNum} 週），出刊日期為 "${nextDate}"。
【目標受眾】：台灣商務人士、自由行旅客、觀光旅遊從業人員。
【文字規範】：必須嚴格使用「台灣繁體中文」，絕對嚴禁出現任何簡體字！
${seasonalPromptBlock}
【教學主題深度與螺旋設計準則（防主題疲乏冷卻期 ✕ 真實品牌地標搭配 ✕ 單字 100% 絕對去重）】：
1. 【防主題疲乏冷卻機制（Theme Fatigue Prevention - 🚨 鐵律）】：
   - 同樣的大主題領域（如：美食小吃、逛街購物、交通移動、飯店住宿、身心放鬆）**嚴禁連續 2 週甚至 3 週連續出現**！
   - 請嚴格檢視下方【歷史已發布主題清單】中最近 2~3 期的主題：
     若最近 2 期已探討過某大領域（例如剛出過「購物/市集」，或剛出過「美食/高空酒吧」），**下期預告（next_issue）絕對禁止再選該大領域**！
     必須強制切換至其他大領域（例如切換至生活日常採購、特色交通、在地文化、商務社交、醫療就醫等），至少間隔 2 週以上冷卻期方可再次螺旋回訪。

2. 【具體真實品牌、特色地標與跨城市地域特色精準搭配（Real-world Grounding - 🚨 重點）】：
   主題發想與情境包裝嚴禁空泛抽象，必須精準結合「泰國真實指標品牌、生活連鎖店、知名地標或不同城市地理風情」：
   - 【生活日常與連鎖品牌】：如 BOOTS / Watsons 藥妝備品與常備藥購買、7-Eleven 泰國小七微波熱食與生活萬用代辦、Big C 超市伴手禮箱購。
   - 【清邁與泰北在地風情】：如清邁週日夜市道地小吃（泰北咖哩麵 Khao Soi、酸肉香腸 Sai Oua、炸豬皮辣椒醬）、清邁真心市集（Jing Jai Market）有機手作、清邁紅色雙條車（Songthaew）隨招隨停與路線議價。
   - 【曼谷特色百貨與生活地標】：如 IconSiam 室內水上市場在地伴手禮、Terminal 21 航廈主題百貨買鞋服、昭披耶河橙旗水上交通船碼頭搭乘。
   - 【海濱離島與特色郊區】：如普吉老街娘惹排骨料理、華欣海濱復古夜市海鮮、安帕瓦水上市場手搖船點心、美功鐵道市場閃火車日常。
   - 【身心療癒特殊場域】：如清邁女子監獄按摩預約與力道溝通、傳統草藥熱敷球與藥草園見學。

3. 【垂直子情境切片原則（同一大領域再次回訪時，切入角度與場域必須截然不同）】：
   當經過冷卻期間隔、再次輪回到相同大領域時，必須切入完全不同的垂直深入子情境與地點，開拓全新的專業字彙群（如逛街：從「洽圖洽文創生活選物」深入到「BOOTS日常藥妝備品」或「Terminal 21鞋靴皮革批發」或「獨立書店文具」）。

4. 【下期預告 next_issue 發想要求】：
   必須同時滿足「防主題疲乏冷卻機制」與「真實品牌/地點搭配」：
   - 預告標題與簡介中必須明確點出「特定品牌/真實地點/城市」與「具體子情境」（例如：《清邁夜市特色小吃全指南：從泰北咖哩麵到酸肉香腸的道地泰語點餐》或《曼谷 BOOTS 與藥妝店實戰：防曬、防蚊與旅行常備用品挑選溝通》），讓讀者感受到極致的生活真實感！

【歷史已發布主題清單（供檢查冷卻期與垂直切入點）】：
${pastTitlesText}

【歷史核心單字黑名單（🚨 系統最高鐵律：單字與衍生詞絕對嚴禁重複！）】：
${pastVocabsText}
※ 核心防重規範：無論本期是否與歷史期數屬於相同大主題，本期 vocab 陣列中所有的泰文單字、以及 extensions 衍生詞，都必須 100% 避開上方黑名單！請依據本期特定場景與真實場域，精選全新、實用且道地的泰語專業詞彙。

【說文解字・詞彙拆解全自動辨識規範】：請針對 vocab 陣列中每個單字進行構詞結構判斷：
  1. 【複合詞與實用片語必須拆解】：凡是由兩個以上具獨立意義之詞素組成的複合詞、動賓短語、偏正詞組（如：ห้องเตียงเดี่ยว、แอร์ไม่เย็น、น้ำไม่ร้อน、เปลี่ยนห้อง、ยาแก้ปวด、คืนภาษี、อาหารทะเล、ลูกค้า、สนามบิน、ใบเสร็จ 等），必須輸出：
     - breakdown：拆解各詞素結構，為包含 thai, phonetic, meaning 的物件陣列（例如 ยาแก้ปวด 拆解為 ยา[藥] + แก้[解/止] + ปวด[疼痛]）。
     - extensions：2~3 個同字根之實用高頻派生詞（包含 thai, phonetic, meaning）。
  2. 【純外來語與單一字根嚴禁拆解】：純音譯外來語（如 คีย์การ์ด Key card、มิเตอร์ Meter）或單一獨立字根詞（如 แพ้、นวด、เบา、แรง），breakdown 與 extensions 一律回傳空陣列 []。

${THAI_PHONETIC_RULES}

請直接回傳合法的 JSON 格式，不要包含額外文字：
{
  "issue_code": "${upcomingIssue.code}",
  "issue_title": "${upcomingIssue.title}",
  "subtitle_part_1": "副標題前半段",
  "subtitle_part_2": "副標題後半段",
  "issue_desc": "本期重點概述",
  "highlights_summary": "9個核心單字 ｜ 5組實用對話句型 ｜ 2大核心語法 ｜ 深度文化專題與單字發音",
  "read_time_minutes": "10",
  "vocab": [
    {
      "thai": "泰文",
      "phonetic": "拼音",
      "pos": "[動詞]",
      "meaning": "繁中釋義",
      "breakdown": [
        {"thai": "字根", "phonetic": "拼音", "meaning": "字義"}
      ],
      "extensions": [
        {"thai": "延伸衍生詞", "phonetic": "拼音", "meaning": "繁中釋義"}
      ]
    }
  ],
  "sentences": [
    {"thai": "泰文句子", "phonetic": "拼音", "meaning": "繁中翻譯"}
  ],
  "grammar": [
    {
      "title": "語法標題",
      "explanation": "解析說明",
      "examples": [
        {"thai": "泰文例句", "phonetic": "拼音", "meaning": "中文"}
      ]
    }
  ],
  "culture": {
    "title": "文化專題標題",
    "paragraphs": ["第1段", "第2段", "第3段"],
    "callout": "線控經理實務備忘（Tour Product Manager Memo）",
    "vocab_items": [
      {"thai": "泰文詞", "phonetic": "拼音", "meaning": "中文釋義"}
    ]
  },
  "email": {
    "subject_line": "【泰語學習週報】VOL. ${upcomingIssue.code} ｜ 主旨",
    "intro_text": "開場導言（HTML 換行以 <br><br> 分隔）",
    "highlights": [
      "1. 亮點一",
      "2. 亮點二",
      "3. 亮點三"
    ]
  },
  "next_issue": {
    "code": "${nextCode}",
    "date": "${nextDate}",
    "title": "下週預告標題（繁體中文，切合商務/生活主題）",
    "desc": "下週預告簡介（吸引讀者期待）"
  }
}
`;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.7
      }
    };

    try {
      const resp = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      if (resp.getResponseCode() === 200) {
        const json = JSON.parse(resp.getContentText());
        let text = json.candidates[0].content.parts[0].text.trim();
        if (text.startsWith("```")) {
          text = text.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "");
        }
        return JSON.parse(text);
      }
    } catch (e) {
      Logger.log("Model " + model + " 失敗: " + e);
    }
  }

  throw new Error("Gemini 模型生成失敗，請檢查 API Key！");
}

/**
 * 清理 Issues 工作表中已存在的 memo 重複標題前綴
 */
function cleanExistingMemos() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheet = ss.getSheetByName("Issues");
  const data = sheet.getDataRange().getValues();
  let updatedCount = 0;
  for (let i = 1; i < data.length; i++) {
    let memo = String(data[i][12] || "");
    if (memo) {
      let cleaned = memo.replace(/^(<b>)?\s*💡?\s*線控經理實務備忘[（(][^）)]*[）)][:：]?\s*(<\/b>)?\s*(<br\s*\/?>)?/i, "").trim();
      if (cleaned !== memo) {
        sheet.getRange(i + 1, 13).setValue(cleaned);
        updatedCount++;
      }
    }
  }
  Logger.log("已清理備忘數量: " + updatedCount);
  return { status: "success", updatedCount: updatedCount };
}
/**
 * 試算表選單觸發的自動補齊歷史單字說文解字入口
 */
function menuBackfillAnatomy() {
  let issueCode = null;
  if (SpreadsheetApp.getUi) {
    try {
      const ui = SpreadsheetApp.getUi();
      const resp = ui.prompt(
        "自動補齊歷史單字說文解字 (Auto-Backfill)",
        "請輸入欲補齊的期數代碼（如 26w43），若留空則自動檢查並補齊所有已發布期數缺漏之複合詞：",
        ui.ButtonSet.OK_CANCEL
      );
      if (resp.getSelectedButton() === ui.Button.OK) {
        issueCode = resp.getResponseText().trim() || null;
      } else {
        return;
      }
    } catch (e) {
      Logger.log("非 UI 執行環境: " + e);
    }
  }
  const result = backfillAnatomyForIssue(issueCode);
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert(
        "回填完成",
        "處理狀態: " + result.status + "\n成功回填單字數量: " + (result.updatedCount || 0) + "\n" + (result.msg || ""),
        SpreadsheetApp.getUi().ButtonSet.OK
      );
    } catch (e) {}
  }
  return result;
}

/**
 * 自動抓取缺少說文解字之單字，呼叫 Gemini API 智慧辨識複合詞結構並自動回填回 Google Sheet
 * @param {string|null} issueCode 指定期數（如 '26w43'），未指定則檢查全體已發布期數
 */
function backfillAnatomyForIssue(issueCode) {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheetVocab = ss.getSheetByName("Vocab");
  if (!sheetVocab) {
    return { status: "error", msg: "找不到 Vocab 工作表" };
  }

  // 確保 F1:G1 標頭存在
  if (!sheetVocab.getRange(1, 6).getValue()) {
    sheetVocab.getRange(1, 6, 1, 2).setValues([["breakdown_json", "extensions_json"]]);
  }

  const data = sheetVocab.getDataRange().getValues();
  const pendingItems = [];

  for (let i = 1; i < data.length; i++) {
    const rowIssue = String(data[i][0]).trim();
    const type = String(data[i][1]).trim();
    const thai = String(data[i][2]).trim();
    const phonetic = String(data[i][3]).trim();
    const meaning = String(data[i][4]).trim();
    const breakdownJson = String(data[i][5] || "").trim();

    // 僅處理指定期數（若未指定則處理所有期數之核心單字）
    if (issueCode && rowIssue !== issueCode) continue;
    if (type !== "core") continue;

    // 若 breakdown_json 已有合法內容（非空且非 []），則跳過
    if (breakdownJson && breakdownJson !== "[]") continue;

    pendingItems.push({
      rowIndex: i + 1,
      issue_code: rowIssue,
      thai: thai,
      phonetic: phonetic,
      meaning: meaning
    });
  }

  if (pendingItems.length === 0) {
    Logger.log("無缺少說文解字之單字需要回填。");
    return { status: "success", msg: "所有核心單字均已完成拆解或已填妥", updatedCount: 0 };
  }

  Logger.log("待呼叫 Gemini 分析拆解之單字數量: " + pendingItems.length);

  // 批次呼叫 Gemini 解析
  const analysisResults = callGeminiBatchAnatomy(pendingItems);
  let updatedCount = 0;

  pendingItems.forEach(item => {
    const res = analysisResults[item.thai];
    if (res) {
      const breakdownStr = (Array.isArray(res.breakdown) && res.breakdown.length > 0) ? JSON.stringify(res.breakdown) : "";
      const extensionsStr = (Array.isArray(res.extensions) && res.extensions.length > 0) ? JSON.stringify(res.extensions) : "";
      sheetVocab.getRange(item.rowIndex, 6, 1, 2).setValues([[breakdownStr, extensionsStr]]);
      if (breakdownStr) updatedCount++;
    }
  });

  SpreadsheetApp.flush();
  Logger.log("回填完成！成功寫入複合詞拆解數量: " + updatedCount);
  return {
    status: "success",
    processedCount: pendingItems.length,
    updatedCount: updatedCount,
    keys: Object.keys(analysisResults),
    msg: "已分析 " + pendingItems.length + " 個單字，成功寫入 " + updatedCount + " 組複合詞拆解資料！"
  };
}

/**
 * 批次呼叫 Gemini 分析複合詞構詞結構
 */
function callGeminiBatchAnatomy(vocabItems) {
  const apiKey = getApiKey();
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  let lastErr = "";

  const prompt = `
你是一位深諳泰語構詞學的資深教育語言學家。請針對以下清單中的泰語單字進行【說文解字・詞彙拆解構詞分析】。

【嚴格規則】：
1. 【複合詞與實用片語必須拆解】：
   - 凡由兩個以上具獨立意義之詞素組合而成的複合詞、動賓片語、偏正結構（例如：ห้องเตียงเดี่ยว, แอร์ไม่เย็น, น้ำไม่ร้อน, เปลี่ยนห้อง, ยาแก้ปวด, คืนภาษี, อาหารทะเล, ลูกค้า, สนามบิน, ใบเสร็จ 等）。
   - 必須輸出 breakdown 陣列：包含各組成詞素之 thai, phonetic, meaning（繁體中文釋義）。
   - 必須輸出 extensions 陣列：2~3 個同字根之高頻實用衍生詞（包含 thai, phonetic, meaning）。
2. 【純音譯外來語與單一字根嚴禁拆解】：
   - 純外來語音譯詞（如 คีย์การ์ด Key card, มิเตอร์ Meter）或單一字根詞（如 แพ้, นวด, เบา, แรง），其 breakdown 與 extensions 一律填入空陣列 []。
3. 【文字規範】：必須嚴格使用「台灣繁體中文」，嚴禁使用簡體字！

${THAI_PHONETIC_RULES}

【待分析單字清單】：
${JSON.stringify(vocabItems.map(v => ({ thai: v.thai, phonetic: v.phonetic, meaning: v.meaning })), null, 2)}

請直接回傳合法的 JSON 物件（Key 為單字的泰文），格式如下：
{
  "單字泰文": {
    "breakdown": [
      {"thai": "詞素", "phonetic": "拼音", "meaning": "字義"}
    ],
    "extensions": [
      {"thai": "衍生詞", "phonetic": "拼音", "meaning": "釋義"}
    ]
  }
}
`;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2
      }
    };

    try {
      const resp = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      if (resp.getResponseCode() === 200) {
        const json = JSON.parse(resp.getContentText());
        let t = json.candidates[0].content.parts[0].text.trim();
        if (t.startsWith("```")) {
          t = t.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "");
        }
        return JSON.parse(t);
      } else {
        lastErr = "HTTP " + resp.getResponseCode() + ": " + resp.getContentText();
        Logger.log("Batch Anatomy Model " + model + " 回應異常: " + lastErr);
      }
    } catch (e) {
      lastErr = String(e);
      Logger.log("Batch Anatomy Model " + model + " 失敗: " + e);
    }
  }

  throw new Error("Gemini 批次說文解字分析失敗: " + lastErr);
}
/**
 * 即時線上分析單一泰語詞彙/片語之說文解字拆解結構 (On-the-fly Word Anatomy)
 * @param {string} word 欲分析之泰文單字或片語
 */
function analyzeSingleWord(word) {
  const cleanWord = String(word || "")
    .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, "")
    .trim();
  if (!cleanWord) {
    return {
      status: "error",
      error_type: "INVALID_INPUT",
      message: "請提供欲分析之泰文單字或片語！"
    };
  }

  const apiKey = getApiKey();
  const models = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
  let lastErr = "";
  let busyCount = 0;

  const prompt = `
你是一位深諳泰語構詞學與實用教學的資深語言學專家。請對以下泰語單字/片語進行【即時說文解字・詞彙拆解構詞分析】。

【待分析詞彙】：${cleanWord}

【嚴格規則】：
1. 【判斷構詞類型】：
   - 凡由兩個以上具獨立意義之詞素組合而成的複合詞、動賓片語、偏正詞組（如：ยาแก้ปวด, คืนภาษี, ห้องเตียงเดี่ยว, แอร์ไม่เย็น 等），請拆解各詞素並列出延伸派生詞。
   - 若為純外來語音譯詞（如 คีย์การ์ด Key card, มิเตอร์ Meter）或單一字根詞（如 แพ้, นวด, เบา, แรง），breakdown 與 extensions 請回傳空陣列 []，並在 note 或 meaning 中簡短說明其構詞特點（例如：純外來語音譯詞，或單一獨立字根不可分割）。
2. 【文字規範】：必須嚴格使用「台灣繁體中文」，嚴禁使用簡體字！

${THAI_PHONETIC_RULES}

請直接回傳合法的 JSON 物件，格式如下：
{
  "thai": "${cleanWord}",
  "phonetic": "羅馬拼音",
  "meaning": "台灣繁體中文釋義（可包含詞性，如 [名詞] 止痛藥）",
  "is_compound": true或false,
  "note": "簡短構詞特色說明（如：由 藥 + 止/解 + 痛 組合而成的實用複合詞）",
  "breakdown": [
    {"thai": "詞素泰文", "phonetic": "拼音", "meaning": "字素中文字義"}
  ],
  "extensions": [
    {"thai": "衍生詞泰文", "phonetic": "拼音", "meaning": "衍生詞繁體中文釋義"}
  ]
}
`;

  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const url = "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + apiKey;
    const payload = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.2
      }
    };

    try {
      const resp = UrlFetchApp.fetch(url, {
        method: "post",
        contentType: "application/json",
        payload: JSON.stringify(payload),
        muteHttpExceptions: true
      });

      const responseCode = resp.getResponseCode();
      const respText = resp.getContentText();

      if (responseCode === 200) {
        const json = JSON.parse(respText);
        let t = json.candidates[0].content.parts[0].text.trim();
        if (t.startsWith("```")) {
          t = t.replace(/^```[a-zA-Z]*\n/, "").replace(/\n```$/, "");
        }
        const parsed = JSON.parse(t);
        parsed.status = "success";
        return parsed;
      } else if (responseCode === 503 || responseCode === 429) {
        busyCount++;
        lastErr = "HTTP " + responseCode + " (" + model + ")";
        Logger.log("WARN: Analyze Single Word Model " + model + " 遭遇限流或滿載 (" + responseCode + "): " + respText);
        if (i < models.length - 1) {
          Utilities.sleep(800);
        }
        continue;
      } else if (responseCode === 404 && i < models.length - 1) {
        lastErr = "HTTP 404 (" + model + ")";
        Logger.log("WARN: Analyze Single Word Model " + model + " 不可用 (404)，自動切換下一備用模型: " + respText);
        continue;
      } else {
        let errDetail = "HTTP " + responseCode;
        try {
          const errJson = JSON.parse(respText);
          if (errJson && errJson.error && errJson.error.message) {
            errDetail += " - " + errJson.error.message;
          }
        } catch (parseErr) {}
        Logger.log("ERROR: Analyze Single Word Model " + model + " 非預期錯誤 (" + responseCode + "): " + respText);
        return {
          status: "error",
          error_type: responseCode === 403 || responseCode === 401 ? "AUTH_ERROR" : "API_ERROR",
          message: responseCode === 403 || responseCode === 401
            ? "API 金鑰無效或權限不足，請檢查後端設定。"
            : "AI 服務請求失敗（" + errDetail + "），請稍後再試。"
        };
      }
    } catch (e) {
      lastErr = String(e);
      Logger.log("Analyze Single Word Model " + model + " 失敗: " + e);
      if (i < models.length - 1) {
        Utilities.sleep(800);
      }
    }
  }

  if (busyCount > 0) {
    return {
      status: "error",
      error_type: "SERVER_BUSY",
      message: "AI 伺服器目前處於尖峰滿載狀態，請稍候 5～10 秒後再點擊查詢一次。"
    };
  }

  return {
    status: "error",
    error_type: "UNKNOWN_ERROR",
    message: "分析服務暫時無法完成請求，請稍後再試。"
  };
}

/**
 * 修正試算表中錯誤之期數週數與出刊日期：
 * 1. 26w46 的發布日期修正為 2026-11-14
 * 2. upcoming 列更正為 26w47 (week: 47, date: 2026-11-21)
 */
function fixUpcomingAndWeekIssue() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheetIssues = ss.getSheetByName("Issues");
  const data = sheetIssues.getDataRange().getValues();
  
  let updated46 = false;
  let updatedUpcoming = false;

  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][0]).trim();
    const status = String(data[i][4]).trim();
    
    // 修正 26w46 之出刊日期 (第 46 週應為 2026-11-14)
    if (code === "26w46" && status === "published") {
      sheetIssues.getRange(i + 1, 4).setValue("2026-11-14");
      updated46 = true;
    }

    // 修正 upcoming 列 (應為 26w47，第 47 週，2026-11-21)
    if (status === "upcoming") {
      sheetIssues.getRange(i + 1, 1).setValue("26w47");
      sheetIssues.getRange(i + 1, 2).setValue("2026");
      sheetIssues.getRange(i + 1, 3).setValue("47");
      sheetIssues.getRange(i + 1, 4).setValue("2026-11-21");
      updatedUpcoming = true;
    }
  }

  SpreadsheetApp.flush();
  const msg = "修正完成！26w46日期更新: " + updated46 + ", upcoming 26w47更新: " + updatedUpcoming;
  Logger.log(msg);
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert("修正完成", msg, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch(e) {}
  }
  return { status: "success", msg: msg, updated46: updated46, updatedUpcoming: updatedUpcoming };
}

/**
 * 更新 26w48 預告主題，避開與 26w44 按摩主題重複，換上文創市集主題
 */
function updateUpcomingIssue26w48() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheetIssues = ss.getSheetByName("Issues");
  const data = sheetIssues.getDataRange().getValues();
  
  let found = false;
  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][0]).trim();
    const status = String(data[i][4]).trim();
    if (code === "26w48" || status === "upcoming") {
      sheetIssues.getRange(i + 1, 1).setValue("26w48");
      sheetIssues.getRange(i + 1, 2).setValue("2026");
      sheetIssues.getRange(i + 1, 3).setValue("48");
      sheetIssues.getRange(i + 1, 4).setValue("2026-11-28");
      sheetIssues.getRange(i + 1, 5).setValue("upcoming");
      sheetIssues.getRange(i + 1, 6).setValue("曼谷文創市集與生活選物挖寶：恰圖恰討價還價、材質詢問與包裝快遞實務");
      sheetIssues.getRange(i + 1, 7).setValue("下週將帶領讀者深入走訪曼谷著名市集與文創工藝選物店，學習詢問手工藝材質、批發與量大議價技巧、瑕疵品更換，以及退稅、快遞寄送回台的必備泰語！");
      found = true;
      break;
    }
  }
  SpreadsheetApp.flush();
  const msg = "26w48 預告主題更新成功（文創市集選物挖寶防重版）";
  Logger.log(msg);
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert("更新完成", msg, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch(e) {}
  }
  return { status: "success", msg: msg, updated: found };
}

/**
 * 更新 26w52 預告主題為【跨年新年特輯】，並將原訂 Jay Fai 主題保留至順延佇列（後續無節慶週次自動回補）
 */
function updateUpcomingIssue26w52() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sheetIssues = ss.getSheetByName("Issues");
  const festivalCol = ensureFestivalTagColumn_(sheetIssues);
  const data = sheetIssues.getDataRange().getValues();

  const newYearTitle = "跨年倒數與新年祝福：泰國跨年文化、煙火倒數與最道地的泰語新年祝賀";
  const newYearDesc = "迎接 2027 跨年倒數盛典！深入探索曼谷昭披耶河煙火倒數（เคานต์ดาวน์）與泰國獨有的跨年誦經祈福（สวดมนต์ข้ามปี）文化，一次掌握最道地的泰語新年祝賀語（สวัสดีปีใหม่）、祈福句型與跨年派對實戰！";

  let found = false;
  let deferredSaved = null;

  for (let i = 1; i < data.length; i++) {
    const code = String(data[i][0] || "").trim();
    const status = String(data[i][4] || "").trim();
    if (code === "26w52" || status === "upcoming") {
      const oldTitle = String(data[i][5] || "").trim();
      const oldDesc = (String(data[i][6] || "") + " " + String(data[i][7] || "")).trim();

      // 若原標題非跨年主題，保存至順延佇列避免遺失
      if (oldTitle && oldTitle.indexOf("跨年") === -1) {
        deferredSaved = { originalCode: code || "26w52", title: oldTitle, desc: oldDesc };
        saveDeferredTopic_(deferredSaved);
      }

      sheetIssues.getRange(i + 1, 1).setValue("26w52");
      sheetIssues.getRange(i + 1, 2).setValue("2026");
      sheetIssues.getRange(i + 1, 3).setValue("52");
      sheetIssues.getRange(i + 1, 4).setValue("2026-12-26");
      sheetIssues.getRange(i + 1, 5).setValue("upcoming");
      sheetIssues.getRange(i + 1, 6).setValue(newYearTitle);
      sheetIssues.getRange(i + 1, 7).setValue(newYearDesc);
      sheetIssues.getRange(i + 1, 8).setValue("");
      sheetIssues.getRange(i + 1, festivalCol).setValue("new_year");
      found = true;
      break;
    }
  }

  SpreadsheetApp.flush();
  const msg = found
    ? "26w52 預告主題已更新為【跨年新年特輯】（festival_tag: new_year），原訂主題已保留至順延佇列。"
    : "找不到 26w52 或 upcoming 列，未進行異動。";
  Logger.log(msg);
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert("更新完成", msg, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {}
  }
  return {
    status: found ? "success" : "not_found",
    msg: msg,
    updated: found,
    festival_tag: "new_year",
    new_title: newYearTitle,
    deferred_topic: deferredSaved || DEFERRED_TOPICS[0]
  };
}

/**
 * 一次性掃描並修正資料庫中 ผู้โดยสาร 對應之錯誤羅馬拼音：
 * phûu-doo-yàan ➔ phûu-dooi-sǎan
 * 涵蓋 Vocab（phonetic、breakdown_json、extensions_json）、Sentences（phonetic）與 Grammar（examples_json）
 */
function fixPhoneticPhuuDooiSaan() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const wrongRegex = /phûu-doo-yàan/gi;
  const correctPhonetic = "phûu-dooi-sǎan";
  const targetThai = "ผู้โดยสาร";
  const details = [];

  // 1. 掃描 Vocab（欄 3: thai, 欄 4: phonetic, 欄 6: breakdown_json, 欄 7: extensions_json）
  const sheetVocab = ss.getSheetByName("Vocab");
  if (sheetVocab) {
    const data = sheetVocab.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const issueCode = String(data[i][0] || "").trim();
      const thai = String(data[i][2] || "");
      const phonetic = String(data[i][3] || "");
      const breakdownJson = String(data[i][5] || "");
      const extensionsJson = String(data[i][6] || "");

      if (thai.indexOf(targetThai) !== -1 && wrongRegex.test(phonetic)) {
        wrongRegex.lastIndex = 0;
        const fixed = phonetic.replace(wrongRegex, correctPhonetic);
        sheetVocab.getRange(i + 1, 4).setValue(fixed);
        details.push({ sheet: "Vocab", row: i + 1, col: "D (phonetic)", issue: issueCode, before: phonetic, after: fixed });
      }
      wrongRegex.lastIndex = 0;

      if (breakdownJson && wrongRegex.test(breakdownJson)) {
        wrongRegex.lastIndex = 0;
        const fixed = breakdownJson.replace(wrongRegex, correctPhonetic);
        sheetVocab.getRange(i + 1, 6).setValue(fixed);
        details.push({ sheet: "Vocab", row: i + 1, col: "F (breakdown_json)", issue: issueCode });
      }
      wrongRegex.lastIndex = 0;

      if (extensionsJson && wrongRegex.test(extensionsJson)) {
        wrongRegex.lastIndex = 0;
        const fixed = extensionsJson.replace(wrongRegex, correctPhonetic);
        sheetVocab.getRange(i + 1, 7).setValue(fixed);
        details.push({ sheet: "Vocab", row: i + 1, col: "G (extensions_json)", issue: issueCode });
      }
      wrongRegex.lastIndex = 0;
    }
  }

  // 2. 掃描 Sentences（欄 3: thai, 欄 4: phonetic）
  const sheetSentences = ss.getSheetByName("Sentences");
  if (sheetSentences) {
    const data = sheetSentences.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const issueCode = String(data[i][0] || "").trim();
      const thai = String(data[i][2] || "");
      const phonetic = String(data[i][3] || "");
      if (thai.indexOf(targetThai) !== -1 && wrongRegex.test(phonetic)) {
        wrongRegex.lastIndex = 0;
        const fixed = phonetic.replace(wrongRegex, correctPhonetic);
        sheetSentences.getRange(i + 1, 4).setValue(fixed);
        details.push({ sheet: "Sentences", row: i + 1, col: "D (phonetic)", issue: issueCode, before: phonetic, after: fixed });
      }
      wrongRegex.lastIndex = 0;
    }
  }

  // 3. 掃描 Grammar（欄 5: examples_json）
  const sheetGrammar = ss.getSheetByName("Grammar");
  if (sheetGrammar) {
    const data = sheetGrammar.getDataRange().getValues();
    for (let i = 1; i < data.length; i++) {
      const issueCode = String(data[i][0] || "").trim();
      const examplesJson = String(data[i][4] || "");
      if (examplesJson.indexOf(targetThai) !== -1 && wrongRegex.test(examplesJson)) {
        wrongRegex.lastIndex = 0;
        const fixed = examplesJson.replace(wrongRegex, correctPhonetic);
        sheetGrammar.getRange(i + 1, 5).setValue(fixed);
        details.push({ sheet: "Grammar", row: i + 1, col: "E (examples_json)", issue: issueCode });
      }
      wrongRegex.lastIndex = 0;
    }
  }

  SpreadsheetApp.flush();
  const msg = "音標修正完成！共更正 " + details.length + " 筆資料（phûu-doo-yàan ➔ phûu-dooi-sǎan）。";
  Logger.log(msg);
  if (SpreadsheetApp.getUi) {
    try {
      SpreadsheetApp.getUi().alert("音標修正完成", msg, SpreadsheetApp.getUi().ButtonSet.OK);
    } catch (e) {}
  }
  return { status: "success", msg: msg, updatedCount: details.length, details: details };
}
