// ==UserScript==
// @name         抖音直播净化·极简版
// @namespace    https://github.com/feelingmao/douyin-live-clean
// @version      1.5.4
// @description  直播画面完整铺满左侧，右侧只留评论区并可用小箭头向右收起；隐藏顶部标题栏、在线观众、礼物飘屏/送礼弹窗、礼物特效、左上角福袋挂件、右下角做任务入口、输入框上方的轮播提示，以及底部那条88px运营栏（它会盖住播放器自己的画质/全屏按钮）。右上角齿轮可切开关：送礼信息、福袋口令、屏蔽礼物特效、显示弹幕、隐藏评论区；齿轮里还能自定义屏蔽词，评论区和弹幕一起过滤。
// @author       feelingmao
// @license      MIT
// @homepageURL  https://github.com/feelingmao/douyin-live-clean
// @supportURL   https://github.com/feelingmao/douyin-live-clean/issues
// @downloadURL  https://raw.githubusercontent.com/feelingmao/douyin-live-clean/main/dist/douyin-live-clean.user.js
// @updateURL    https://raw.githubusercontent.com/feelingmao/douyin-live-clean/main/dist/douyin-live-clean.user.js
// @match        *://live.douyin.com/*
// @match        *://www.douyin.com/follow/live/*
// @match        *://www.douyin.com/live/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  var STYLE_ID = 'dy-live-clean-style';
  var EFFECT_ID = 'dy-live-clean-effect';
  var ENABLED = true;

  // ---------- 配置 ----------
  var CFG_KEY = 'dyCleanCfg5';
  var CFG = { gift: true, fudai: false, effect: true, danmaku: true, noChat: false, keep: false, words: [] };
  try {
    var raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      for (var k in CFG) {
        if (k === 'words') continue;
        if (typeof o[k] === 'boolean') CFG[k] = o[k];
      }
      if (Array.isArray(o.words)) {
        CFG.words = o.words.filter(function (w) { return typeof w === 'string' && w.trim(); });
      }
    }
  } catch (e) {}
  function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) {} }

  // 自定义屏蔽词：评论区按整条消息文本匹配，弹幕在绘制入口按文字匹配，共用同一份词表
  var WORDS = [];
  function refreshWords() {
    WORDS = [];
    for (var i = 0; i < CFG.words.length; i++) {
      var w = (CFG.words[i] || '').trim().toLowerCase();
      if (w) WORDS.push(w);
    }
  }
  function hitWord(text) {
    if (!WORDS.length || !text) return false;
    var t = String(text).toLowerCase();
    for (var i = 0; i < WORDS.length; i++) {
      if (t.indexOf(WORDS[i]) !== -1) return true;
    }
    return false;
  }
  refreshWords();

  // 送礼 / 灯牌 / 粉丝团 / 点赞这类文案的统一判定：DOM 消息与 canvas 弹幕共用
  var GIFT_RE = /(送出了|送出|赠送|豪礼|打赏|粉丝团灯牌|点亮粉丝团|加入粉丝团|点亮了|为主播点赞了|抢到了福袋|粉丝团\s*×|×\s*1\s*$)/;
  var FUDAI_RE = /(福袋口令|口令[:：]|口令是|输入口令|领取口令|口令红包|福袋已开)/;
  var SYS_RE = /(欢迎来到直播间|抖音严禁未成年人直播|谨防网络诈骗|理性消费，如主播|严禁违法违规、低俗色情)/;

  // ---------- canvas 弹幕里的礼物文案 ----------
  // 弹幕是 canvas 逐帧画的，DOM 里没有文字节点，只能从绘制入口拦
  function hookDanmakuCanvas() {
    if (window.__dyCleanCanvasHooked) return;
    window.__dyCleanCanvasHooked = true;
    var protos = [
      window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype,
      window.OffscreenCanvasRenderingContext2D && window.OffscreenCanvasRenderingContext2D.prototype
    ];
    protos.forEach(function (proto) {
      if (!proto || !proto.fillText || proto.__dyHooked) return;
      proto.__dyHooked = true;
      ['fillText', 'strokeText'].forEach(function (fn) {
        var orig = proto[fn];
        proto[fn] = function (text) {
          try {
            if (typeof text === 'string') {
              if (hitWord(text)) return;
              if (CFG.gift && GIFT_RE.test(text)) return;
            }
          } catch (e) {}
          return orig.apply(this, arguments);
        };
      });
    });
  }
  hookDanmakuCanvas();

  // ---------- 结构样式（始终生效） ----------
  var BASE_CSS = [
    // 顶部标题栏、礼物常驻元素
    '#room_info_bar',
    '[data-e2e="exhibition-banner"]',
    '[data-e2e="gifts-container"]',
    '[data-e2e="gift-btn"]',
    '[data-e2e="gifts-switch"]',
    '[data-e2e="recharge-btn"]',
    '[data-e2e="gift-setting"]',
    '[class*="gift_item_gift_bar"]',
    '[class*="giftRechargeContaner"]',

    // 播放器的礼物覆盖层：送礼弹窗 / 礼物特效 / 礼物菜单（按固定 id 摘，比哈希类名稳）
    '#GiftTrayLayout',
    '#GiftEffectLayout',
    '#GiftMenuLayout',

    // 底部 88px 运营栏：浮在画面上会压住播放器自带的画质 / 全屏按钮
    '[class*="OperatingBarPluginContainer"]',

    // 左上角福袋挂件及其倒计时
    '[class*="ShortTouchContainer"]:has(.redpacket)'
  ].map(function (s) { return s + '{display:none !important;}'; }).join('\n');

  BASE_CSS += '\n' + [
    // 播放器铺满左列
    '[class*="__livingPlayer__"]{padding:0 !important;height:100% !important;}',
    '[class*="__livingPlayer__"] > div{width:100% !important;height:100% !important;}',
    '.pip-anchor{width:100% !important;height:100% !important;}',
    '[class*="LivePlayer_LivingPlayer"]{width:100% !important;height:100% !important;}',
    'video{width:100% !important;height:100% !important;left:0 !important;top:0 !important;object-fit:contain !important;}',
    '[class*="CanvasDanmakuPlugin"]{height:100% !important;top:0 !important;pointer-events:none !important;}',
    '[class*="DanmakuPlugin"]{pointer-events:none !important;}',
    '[data-dy-hidden]{display:none !important;}',
    'body.dy-keep [data-dy-hidden]{display:block !important;visibility:hidden !important;pointer-events:none !important;}'
  ].join('\n');

  // 礼物特效（受开关控制）
  var EFFECT_CSS = [
    '[class*="GiftEffectPlugin"]',
    '[class*="GiftPanel"]',
    '[class*="giftEffect"]',
    '[class*="GiftTrayPlugin"]'
  ].map(function (s) { return s + '{display:none !important;}'; }).join('\n');

  function toggleStyle(id, css, on) {
    var el = document.getElementById(id);
    if (!on) {
      if (el) el.disabled = true;
      return;
    }
    if (!el) {
      el = document.createElement('style');
      el.id = id;
      el.textContent = css;
      (document.head || document.documentElement).appendChild(el);
    } else {
      el.disabled = false;
    }
  }
  function syncKeep() {
    if (document.body) document.body.classList.toggle('dy-keep', !!CFG.keep);
  }
  function injectStyle() {
    syncKeep();
    toggleStyle(STYLE_ID, BASE_CSS, true);
    toggleStyle(EFFECT_ID, EFFECT_CSS, CFG.effect);
  }

  // ---------- 各类挂件 ----------
  // 左上角福袋 / 红包类挂件：连它的 ShortTouch 壳一起藏，避免留一个空位
  function hideLuckyBag() {
    var marks = document.querySelectorAll('.redpacket,[class*="redpacket"],[class*="RedPacket"],[class*="luckyBag"],[class*="LuckyBag"]');
    for (var i = 0; i < marks.length; i++) {
      var n = marks[i], box = null;
      for (var d = 0; d < 5 && n; d++, n = n.parentElement) {
        if (n.classList && n.classList.contains('ShortTouchContainer')) { box = n; break; }
      }
      if (!box) box = marks[i].parentElement;
      if (!box) continue;
      var v = document.querySelector('video');
      if (v && box.contains(v)) continue;
      box.style.setProperty('display', 'none', 'important');
    }
  }

  // 在线观众面板：只藏“装观众的那一层”，包住评论区的层一律不碰
  function hideAudience() {
    var anchor = document.querySelector('[data-e2e="live-room-audience"]');
    if (!anchor) return;
    var target = null, n = anchor;
    for (var i = 0; i < 5 && n; i++, n = n.parentElement) {
      if (n.querySelector && n.querySelector('.webcast-chatroom')) break;
      var h = n.getBoundingClientRect().height;
      if (h > 300) break;
      if (h > 0) target = n;
    }
    if (target && !target.querySelector('.webcast-chatroom')) {
      target.style.setProperty('display', 'none', 'important');
    }
  }

  // 输入框上方那条轮播提示：一个只有 30 多像素高、同样叫 webcast-chatroom___list 的横条
  //（里面轮播「某某 来了」这类消息），主列表是几百像素高，按高度就能分开
  function hideChatTicker() {
    var chat = document.querySelector('.webcast-chatroom');
    if (!chat) return;
    var lists = chat.querySelectorAll('div.webcast-chatroom___list');
    for (var i = 0; i < lists.length; i++) {
      var el = lists[i];
      var cnt = el.querySelectorAll('.webcast-chatroom___item').length;
      if (cnt > 2) continue;
      var h = el.getBoundingClientRect().height;
      if (h > 60) continue;
      if (el.style.display !== 'none') el.style.setProperty('display', 'none', 'important');
      var shell = el.parentElement;
      if (shell && shell !== chat && shell.querySelectorAll('.webcast-chatroom___item').length <= 2 &&
          shell.getBoundingClientRect().height <= 60) {
        if (shell.style.display !== 'none') shell.style.setProperty('display', 'none', 'important');
      }
    }
    var msgs = chat.querySelectorAll('.webcast-chatroom___bottom-message');
    for (var j = 0; j < msgs.length; j++) {
      var wrap = msgs[j].parentElement;
      if (wrap && wrap.getBoundingClientRect().height <= 48) {
        wrap.style.setProperty('display', 'none', 'important');
      }
    }
  }

  // 评论区撑满右侧剩余高度
  var expandedFor = null;
  function expandChat() {
    var chat = document.querySelector('.webcast-chatroom');
    if (!chat || expandedFor === chat) return;
    expandedFor = chat;
    var e = chat;
    for (var k = 0; k < 6 && e; k++, e = e.parentElement) {
      if (e.style && e.style.display === 'none' && e.contains(chat)) e.style.removeProperty('display');
    }
    var n = chat.parentElement;
    for (var i = 0; i < 4 && n && n !== document.body; i++) {
      var p = n.parentElement;
      n.style.setProperty('min-height', '0', 'important');
      if (p && getComputedStyle(p).display === 'flex') n.style.setProperty('flex', '1 1 auto', 'important');
      else n.style.setProperty('height', '100%', 'important');
      n = p;
    }
  }

  // 底部 88px 运营栏：整条从排版里去掉
  function hideBarStrip() {
    var bar = document.querySelector('[class*="OperatingBarPluginContainer"]');
    if (!bar) return;
    if (bar.style.display === 'none') return;
    bar.style.setProperty('display', 'none', 'important');
    var wrap = bar.parentElement;
    if (!wrap) return;
    var video = document.querySelector('video');
    if (video && wrap.contains(video)) return;
    var r = wrap.getBoundingClientRect();
    if (r.width > 0 && r.height > 0 && r.height <= 120) wrap.style.setProperty('display', 'none', 'important');
  }

  // 弹幕层：整块 canvas，只能整层开关
  function applyDanmaku() {
    var v = document.querySelector('video');
    if (!v) return;
    var vr = v.getBoundingClientRect();
    var cs = document.querySelectorAll('canvas');
    for (var i = 0; i < cs.length; i++) {
      var c = cs[i];
      if (c.getAttribute('data-dy-danmaku') === '1') continue;
      var r = c.getBoundingClientRect();
      if (r.width > 100 && Math.abs(r.width - vr.width) < 8 && Math.abs(r.height - vr.height) < 8) {
        c.setAttribute('data-dy-danmaku', '1');
      }
    }
    var list = document.querySelectorAll('canvas[data-dy-danmaku="1"]');
    for (var j = 0; j < list.length; j++) {
      if (CFG.danmaku) list[j].style.removeProperty('display');
      else list[j].style.setProperty('display', 'none', 'important');
    }
  }

  // 兜底：万一礼物文案又回到 DOM（不是 canvas），画面里这类小文本块也藏掉
  function hideGiftDom() {
    if (!CFG.gift) return;
    var player = document.querySelector('[class*="LivePlayer_LivingPlayer"]');
    if (!player) return;
    var all = player.querySelectorAll('div,span');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.children.length) continue;
      var t = (el.textContent || '').replace(/\s+/g, '');
      if (!t || t.length > 40 || !GIFT_RE.test(t)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 6) continue;
      var box = el;
      for (var d = 0; d < 3 && box.parentElement && box.parentElement !== player; d++) box = box.parentElement;
      box.style.setProperty('display', 'none', 'important');
    }
  }

  // ---------- 评论区收起 / 展开 ----------
  var CHAT_HIDDEN = false;
  var TOGGLE = null;

  function getColumns() {
    var chat = document.querySelector('.webcast-chatroom');
    var video = document.querySelector('video');
    if (!chat || !video || !chat.parentElement) return null;
    var n = chat;
    while (n.parentElement && !n.parentElement.contains(video)) n = n.parentElement;
    return n.parentElement ? n : null;
  }

  function placeToggle() {
    if (!TOGGLE) return;
    var col = CHAT_HIDDEN ? null : getColumns();
    var w = col ? col.getBoundingClientRect().width : 0;
    var r = (CHAT_HIDDEN ? 8 : w + 4) + 'px';
    if (TOGGLE.style.right !== r) TOGGLE.style.right = r;
    var t = CHAT_HIDDEN ? '‹' : '›';
    if (TOGGLE.textContent !== t) TOGGLE.textContent = t;
  }

  function makeToggle() {
    if (TOGGLE && document.body.contains(TOGGLE)) return TOGGLE;
    var b = document.createElement('div');
    b.id = 'dy-clean-toggle';
    b.setAttribute('title', '收/展开评论区');
    b.textContent = '›';
    b.style.cssText = [
      'position:fixed', 'top:50%', 'transform:translateY(-50%)',
      'width:18px', 'height:56px', 'line-height:56px', 'text-align:center',
      'background:rgba(0,0,0,.45)', 'color:#fff', 'font-size:16px',
      'border-radius:6px 0 0 6px', 'cursor:pointer', 'z-index:2147483000',
      'user-select:none', 'font-family:sans-serif', 'opacity:.35',
      'transition:opacity .15s, right .2s'
    ].join(';');
    b.addEventListener('mouseenter', function () { b.style.opacity = '1'; });
    b.addEventListener('mouseleave', function () { b.style.opacity = '.35'; });
    b.addEventListener('click', function (e) {
      e.stopPropagation();
      e.preventDefault();
      var col = getColumns();
      if (!col) return;
      CHAT_HIDDEN = !CHAT_HIDDEN;
      if (CHAT_HIDDEN) col.style.setProperty('display', 'none', 'important');
      else col.style.removeProperty('display');
      placeToggle();
    }, true);
    document.body.appendChild(b);
    TOGGLE = b;
    placeToggle();
    return b;
  }

  // 可选：整块评论区一起收掉（默认关）
  function applyNoChat() {
    var col = getColumns();
    if (!col) return;
    if (CFG.noChat) {
      col.style.setProperty('display', 'none', 'important');
      if (TOGGLE) TOGGLE.style.setProperty('display', 'none', 'important');
    } else {
      if (!CHAT_HIDDEN) col.style.removeProperty('display');
      if (TOGGLE) TOGGLE.style.removeProperty('display');
    }
  }

  // ---------- 右下角“做任务 / 宝箱”入口 ----------
  var TASK_TIMER = null;
  var TASK_TEXT = /^(做任务|做任务赚金币|任务|宝箱|开宝箱|领宝箱|去完成|做任务领奖|赚金币)$/;

  function hideTaskEntry() {
    var video = document.querySelector('video');
    var all = document.querySelectorAll('button,div,span,a');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      var t = (el.textContent || '').replace(/\s+/g, '');
      if (!t || t.length > 8 || !TASK_TEXT.test(t)) continue;
      if (el.getBoundingClientRect().width <= 0) continue;
      var best = el, n = el;
      for (var d = 0; d < 4 && n && n.parentElement; d++) {
        var p = n.parentElement;
        if (video && p.contains(video)) break;
        var pb = p.getBoundingClientRect();
        if (pb.width <= 0 || pb.width > 260 || pb.height > 220) break;
        best = p; n = p;
      }
      best.style.setProperty('display', 'none', 'important');
    }
  }
  function hideTaskSoon() {
    if (TASK_TIMER) return;
    TASK_TIMER = setTimeout(function () { TASK_TIMER = null; hideTaskEntry(); }, 1200);
  }

  // ---------- 评论区过滤 ----------
  var WHAT = 'data-dy-hidden';

  function isChatItem(el) {
    return !!el && el.nodeType === 1 && (el.className || '').toString().indexOf('webcast-chatroom___item') !== -1;
  }
  function textOf(el) { return (el.innerText || '').replace(/\s+/g, ''); }

  // 管理员角标：文字 / 伪元素 / 图片三路兜
  function pseudoText(el) {
    var s = '';
    try {
      s = (getComputedStyle(el, '::before').content || '') + (getComputedStyle(el, '::after').content || '');
    } catch (e) {}
    return s.replace(/["']/g, '');
  }
  function isAdminItem(el) {
    var kids = el.querySelectorAll('*');
    for (var i = 0; i < kids.length; i++) {
      var c = kids[i];
      if (c.tagName === 'IMG') {
        if (/admin|manager/i.test(c.getAttribute('src') || '') || /管/.test(c.getAttribute('alt') || '')) return true;
        continue;
      }
      var cls = (c.className || '').toString();
      if (/admin|manager/i.test(cls)) return true;
      if ((c.textContent || '').trim() === '管') return true;
      var r = c.getBoundingClientRect();
      if (r.width > 0 && r.width <= 30 && r.height <= 26 && /管/.test(pseudoText(c))) return true;
    }
    var nick = el.querySelector('[class*="nickname"]');
    return !!(nick && /管/.test(pseudoText(nick)));
  }
  function isGiftItem(el) {
    if (/gift/i.test((el.className || '').toString())) return true;
    var t = textOf(el);
    return !!t && t.length < 80 && GIFT_RE.test(t);
  }
  function isFudaiItem(el) {
    var t = textOf(el);
    return !!t && t.length < 120 && FUDAI_RE.test(t);
  }
  function isSysItem(el) {
    var t = textOf(el);
    return !!t && SYS_RE.test(t);
  }

  var HIDDEN = [];
  function markHide(el, why) {
    el.__dyWhy = why;
    if (el.getAttribute(WHAT) !== why) el.setAttribute(WHAT, why);
    if (HIDDEN.indexOf(el) === -1) HIDDEN.push(el);
    if (HIDDEN.length > 400) HIDDEN = HIDDEN.slice(-400);
  }
  // 抖音的虚拟列表会重渲染单条评论，把标记洗掉，这里按名单补回来，比 3 秒整轮重扫顺滑得多
  function reassert() {
    for (var i = HIDDEN.length - 1; i >= 0; i--) {
      var el = HIDDEN[i];
      if (!el || !el.isConnected) { HIDDEN.splice(i, 1); continue; }
      if (!el.hasAttribute(WHAT)) el.setAttribute(WHAT, el.__dyWhy || 'x');
    }
  }
  function restoreAll() {
    var hit = document.querySelectorAll('[' + WHAT + ']');
    for (var i = 0; i < hit.length; i++) {
      hit[i].style.removeProperty('display');
      hit[i].removeAttribute(WHAT);
    }
    HIDDEN.length = 0;
  }

  function judgeItem(it) {
    if (!isChatItem(it)) return;
    if (it.hasAttribute(WHAT)) return;
    if (isSysItem(it)) { markHide(it, 'sys'); return; }
    if (isAdminItem(it)) { markHide(it, 'admin'); return; }
    if (hitWord(textOf(it))) { markHide(it, 'word'); return; }
    if (CFG.gift && isGiftItem(it)) { markHide(it, 'gift'); return; }
    if (CFG.fudai && isFudaiItem(it)) markHide(it, 'fudai');
  }
  function purge(root) {
    if (!ENABLED || !root) return;
    if (root.nodeType === 1 && isChatItem(root)) judgeItem(root);
    if (!root.querySelectorAll) return;
    var items = root.querySelectorAll('.webcast-chatroom___item');
    for (var i = 0; i < items.length; i++) judgeItem(items[i]);
  }

  // ---------- 右上角齿轮 ----------
  function makePanel() {
    if (document.getElementById('dy-clean-gear')) return;

    var gear = document.createElement('div');
    gear.id = 'dy-clean-gear';
    gear.textContent = '⚙';
    gear.title = '净化设置';
    gear.style.cssText = 'position:fixed;right:6px;top:6px;width:24px;height:24px;line-height:24px;text-align:center;' +
      'border-radius:6px;background:rgba(0,0,0,.45);color:#fff;font-size:14px;cursor:pointer;' +
      'z-index:2147483002;user-select:none;opacity:.5';

    var box = document.createElement('div');
    box.id = 'dy-clean-panel';
    box.style.cssText = 'position:fixed;right:6px;top:34px;width:212px;z-index:2147483002;display:none;' +
      'background:rgba(18,18,18,.92);color:#eee;font:12px/1.9 -apple-system,"Microsoft YaHei",sans-serif;' +
      'padding:8px 10px;border-radius:8px;box-shadow:0 2px 12px rgba(0,0,0,.45);user-select:none';
    box.addEventListener('click', function (e) { e.stopPropagation(); });

    var rows = [
      { key: 'gift', label: '屏蔽送礼信息' },
      { key: 'fudai', label: '屏蔽福袋口令' },
      { key: 'effect', label: '屏蔽礼物特效' },
      { key: 'danmaku', label: '保留弹幕' },
      { key: 'noChat', label: '隐藏评论区' },
      { key: 'keep', label: '屏蔽后保留空位(不跳)' }
    ];
    rows.forEach(function (r) {
      var lab = document.createElement('label');
      lab.style.cssText = 'display:flex;align-items:center;gap:6px;cursor:pointer;white-space:nowrap';
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !!CFG[r.key];
      cb.style.cssText = 'margin:0;accent-color:#22c55e;cursor:pointer';
      cb.addEventListener('change', function () {
        CFG[r.key] = cb.checked;
        saveCfg();
        if (r.key === 'effect' || r.key === 'keep') { injectStyle(); purge(document); }
        else if (r.key === 'danmaku') applyDanmaku();
        else if (r.key === 'noChat') applyNoChat();
        else { restoreAll(); purge(document); }
      });
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(r.label));
      box.appendChild(lab);
    });

    // 自定义屏蔽词：换行 / 逗号 / 顿号 / 空格分隔，改动 300ms 后生效
    var wrap = document.createElement('div');
    wrap.style.cssText = 'margin-top:6px;padding-top:6px;border-top:1px solid rgba(255,255,255,.12)';
    var tip = document.createElement('div');
    tip.textContent = '屏蔽词（逗号或换行分隔）';
    tip.style.cssText = 'font-size:11px;opacity:.7;margin-bottom:4px';
    var ta = document.createElement('textarea');
    ta.value = CFG.words.join('\n');
    ta.placeholder = '每行一个，也可用逗号';
    ta.spellcheck = false;
    ta.style.cssText = 'width:100%;height:64px;box-sizing:border-box;resize:vertical;background:rgba(255,255,255,.08);' +
      'color:#eee;border:1px solid rgba(255,255,255,.16);border-radius:4px;font:11px/1.5 inherit;padding:3px 5px;' +
      'user-select:text;outline:none;display:block';
    var wtimer = null;
    ta.addEventListener('input', function () {
      if (wtimer) clearTimeout(wtimer);
      wtimer = setTimeout(function () {
        wtimer = null;
        CFG.words = ta.value.split(/[\n,，、;；\s]+/)
          .map(function (v) { return v.trim(); })
          .filter(function (v) { return v.length > 0; });
        saveCfg();
        refreshWords();
        restoreAll();
        purge(document);
      }, 300);
    });
    wrap.appendChild(tip);
    wrap.appendChild(ta);
    box.appendChild(wrap);

    gear.addEventListener('click', function (e) {
      e.stopPropagation();
      box.style.display = box.style.display === 'none' ? 'block' : 'none';
    });
    gear.addEventListener('mouseenter', function () { gear.style.opacity = '1'; });
    gear.addEventListener('mouseleave', function () { gear.style.opacity = '.5'; });

    document.body.appendChild(box);
    document.body.appendChild(gear);
  }

  // ---------- 主流程 ----------
  function apply() {
    injectStyle();
    hideLuckyBag();
    hideAudience();
    hideBarStrip();
    hideChatTicker();
    expandChat();
    bindPinEvents();
    makeToggle();
    placeToggle();
    makePanel();
    purge(document);
    hideTaskSoon();
    applyDanmaku();
    applyNoChat();
    hideGiftDom();
  }

  // 布局类重活合并到一帧里做，避免 DOM 抖动时反复重排
  var queued = false;
  function scheduleApply() {
    if (queued) return;
    queued = true;
    (window.requestAnimationFrame || setTimeout)(function () {
      queued = false;
      if (ENABLED) apply();
    }, 16);
  }

  // 新插入的评论先是空壳，文字随后才填进来；只按插入那一刻判定会漏，等 4 秒兜底又太慢，
  // 中途那一段就是肉眼看到的“闪一下”。所以文字一变动就立刻重判这一条。
  function judgeNode(node) {
    var el = node && (node.nodeType === 1 ? node : node.parentElement);
    if (!el || !el.closest) return;
    var it = el.closest('.webcast-chatroom___item');
    if (it) judgeItem(it);
  }

  var RECENT = [];
  function markRecent(el) {
    el.__dyT = Date.now();
    if (RECENT.indexOf(el) === -1) RECENT.push(el);
    if (RECENT.length > 60) RECENT = RECENT.slice(-60);
  }
  function judgeRecent() {
    var now = Date.now();
    for (var i = RECENT.length - 1; i >= 0; i--) {
      var el = RECENT[i];
      if (!el || !el.isConnected) { RECENT.splice(i, 1); continue; }
      judgeItem(el);
      if (now - (el.__dyT || 0) > 2500) RECENT.splice(i, 1);
    }
  }

  var PINNED = null, USER_AWAY = false, lastUserAct = 0, selfTop = -1;

  // 从最后一条评论往上找它真正的滚动祖先，比在全文档里扫「谁 overflow 是 auto」准
  function scrollerOf() {
    var items = document.querySelectorAll('.webcast-chatroom___item');
    var n = items.length ? items[items.length - 1].parentElement : null;
    for (var i = 0; i < 10 && n; i++, n = n.parentElement) {
      if (n.scrollHeight - n.clientHeight < 10) continue;
      var oy = getComputedStyle(n).overflowY;
      if (oy === 'auto' || oy === 'scroll') { harden(n); return n; }
    }
    return null;
  }

  function harden(n) {
    n.style.setProperty('scroll-behavior', 'auto', 'important');
    n.style.setProperty('overflow-anchor', 'none', 'important');
    n.style.setProperty('scroll-snap-type', 'none', 'important');
  }

  function snap(s) {
    var max = s.scrollHeight - s.clientHeight;
    if (max < 0) return;
    if (s.scrollTop !== max) s.scrollTop = max;
    selfTop = s.scrollTop;
  }

  function pinBottom() {
    if (!ENABLED || document.hidden) return;
    if (!PINNED || !PINNED.isConnected) PINNED = scrollerOf();
    var s = PINNED;
    if (!s) return;
    if (USER_AWAY && Date.now() - lastUserAct > 4000) USER_AWAY = false;
    if (USER_AWAY) return;
    snap(s);
  }

  // 抖音自己挪的滚动条（删旧条、插新条、虚拟列表重排）一律按回底部；
  // 只有用户自己往上翻/拖滚动条，才允许列表停在半路，松手 4 秒后恢复跟随
  function onChatScroll() {
    var s = PINNED;
    if (!s || !ENABLED) return;
    if (Math.abs(s.scrollTop - selfTop) <= 2) return;
    if (s.scrollTop < selfTop - 2) {
      if (!USER_AWAY) snap(s);
      return;
    }
    selfTop = s.scrollTop;
  }

  function bindPinEvents() {
    if (!PINNED || !PINNED.isConnected) PINNED = scrollerOf();
    var s = PINNED;
    if (!s || s.__dyPinBound) return;
    s.__dyPinBound = true;
    s.addEventListener('scroll', onChatScroll, { passive: true });
    s.addEventListener('wheel', function (e) {
      lastUserAct = Date.now();
      if (e.deltaY < 0) USER_AWAY = true;
    }, { passive: true });
    s.addEventListener('mousedown', function () { lastUserAct = Date.now(); USER_AWAY = true; }, { passive: true });
    s.addEventListener('touchstart', function () { lastUserAct = Date.now(); USER_AWAY = true; }, { passive: true });
    snap(s);
  }
  function pinLoop() {
    requestAnimationFrame(pinLoop);
    if (!ENABLED || document.hidden) return;
    pinBottom();
  }

  function observe() {
    var mo = new MutationObserver(function (muts) {
      if (!ENABLED) return;
      var needLayout = false;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'characterData') { judgeNode(m.target); continue; }
        var added = m.addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) { judgeNode(n); continue; }
          var cn = (n.className || '').toString();
          if (cn.indexOf('webcast-chatroom___item') !== -1) { markRecent(n); purge(n); continue; }
          if (/webcast-chatroom|live-room-audience|OperatingBarPlugin|ShortTouch|GiftTray/.test(cn)) needLayout = true;
          purge(n);
          judgeNode(n);
        }
        judgeNode(m.target);
      }
      pinBottom();
      if (needLayout) scheduleApply();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  window.addEventListener('keydown', function (e) {
    if (!e.ctrlKey || !e.altKey || e.key.toLowerCase() !== 'g') return;
    ENABLED = !ENABLED;
    toggleStyle(STYLE_ID, BASE_CSS, ENABLED);
    toggleStyle(EFFECT_ID, EFFECT_CSS, ENABLED && CFG.effect);
    if (ENABLED) apply();
  }, true);

  injectStyle();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply);
  else apply();
  observe();
  setTimeout(apply, 1200);
  setTimeout(apply, 3500);
  setInterval(function () {
    if (!ENABLED || document.hidden) return;
    hideBarStrip();
    hideLuckyBag();
    hideChatTicker();
    purge(document);
    applyDanmaku();
    hideGiftDom();
  }, 4000);
  setInterval(function () {
    if (!ENABLED || document.hidden) return;
    reassert();
  }, 700);
  setInterval(function () {
    if (!ENABLED || document.hidden) return;
    judgeRecent();
  }, 250);
  requestAnimationFrame(pinLoop);
  setInterval(pinBottom, 200);
})();
