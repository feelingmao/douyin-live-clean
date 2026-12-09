// ==UserScript==
// @name         抖音直播净化·极简版
// @namespace    https://github.com/feelingmao/douyin-live-clean
// @version      1.3.0
// @description  直播画面完整铺满左侧，右侧只留评论区并可用小箭头向右收起；隐藏顶部标题栏、在线观众、礼物飘屏/送礼弹窗、礼物特效、左上角福袋挂件、右下角做任务入口，以及底部那条88px运营栏（它会盖住播放器自己的画质/全屏按钮）。右上角齿轮可切开关：送礼信息、福袋口令、屏蔽礼物特效、显示弹幕、隐藏评论区。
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
  var CFG_KEY = 'dyCleanCfg4';
  var CFG = { gift: true, fudai: false, effect: true, danmaku: true, noChat: false };
  try {
    var raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      var o = JSON.parse(raw);
      for (var k in CFG) if (typeof o[k] === 'boolean') CFG[k] = o[k];
    }
  } catch (e) {}
  function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(CFG)); } catch (e) {} }

  // 送礼 / 灯牌 / 粉丝团 / 点赞这类文案的统一判定：DOM 消息与 canvas 弹幕共用
  var GIFT_RE = /(送出了|送出|赠送|豪礼|打赏|粉丝团灯牌|点亮粉丝团|加入粉丝团|点亮了|为主播点赞了|抢到了福袋)/;
  var FUDAI_RE = /(福袋口令|口令[:：]|口令是|输入口令|领取口令|口令红包|福袋已开)/;
  var SYS_RE = /(欢迎来到直播间|抖音严禁未成年人直播|谨防网络诈骗|理性消费，如主播|严禁违法违规、低俗色情)/;

  // ---------- canvas 弹幕里的礼物文案 ----------
  // 弹幕是 canvas 逐帧画的，DOM 里没有文字节点，只能从绘制入口拦
  function hookDanmakuCanvas() {
    if (window.__dyCleanCanvasHooked) return;
    window.__dyCleanCanvasHooked = true;
    var proto = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
    if (!proto || !proto.fillText) return;
    ['fillText', 'strokeText'].forEach(function (fn) {
      var orig = proto[fn];
      proto[fn] = function (text) {
        try {
          if (CFG.gift && typeof text === 'string' && GIFT_RE.test(text)) return;
        } catch (e) {}
        return orig.apply(this, arguments);
      };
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
    '[class*="DanmakuPlugin"]{pointer-events:none !important;}'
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
  function injectStyle() {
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

  // 评论区撑满右侧剩余高度
  function expandChat() {
    var chat = document.querySelector('.webcast-chatroom');
    if (!chat) return;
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
    TOGGLE.style.right = (CHAT_HIDDEN ? 8 : w + 4) + 'px';
    TOGGLE.textContent = CHAT_HIDDEN ? '‹' : '›';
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

  function markHide(el, why) {
    if (el.getAttribute(WHAT) === why) return;
    el.setAttribute(WHAT, why);
    el.style.setProperty('display', 'none', 'important');
  }
  function restoreAll() {
    var hit = document.querySelectorAll('[' + WHAT + ']');
    for (var i = 0; i < hit.length; i++) hit[i].style.removeProperty('display');
  }

  function purge(root) {
    if (!ENABLED || !root || !root.querySelectorAll) return;
    var items = root.querySelectorAll('.webcast-chatroom___item');
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (!isChatItem(it)) continue;
      if (isSysItem(it)) { markHide(it, 'sys'); continue; }
      if (isAdminItem(it)) { markHide(it, 'admin'); continue; }
      if (CFG.gift && isGiftItem(it)) { markHide(it, 'gift'); continue; }
      if (CFG.fudai && isFudaiItem(it)) markHide(it, 'fudai');
    }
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
    box.style.cssText = 'position:fixed;right:6px;top:34px;width:150px;z-index:2147483002;display:none;' +
      'background:rgba(18,18,18,.92);color:#eee;font:12px/1.9 -apple-system,"Microsoft YaHei",sans-serif;' +
      'padding:8px 10px;border-radius:8px;box-shadow:0 2px 12px rgba(0,0,0,.45);user-select:none';

    var rows = [
      { key: 'gift', label: '送礼信息' },
      { key: 'fudai', label: '福袋口令' },
      { key: 'effect', label: '屏蔽礼物特效' },
      { key: 'danmaku', label: '显示弹幕' },
      { key: 'noChat', label: '隐藏评论区' }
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
        if (r.key === 'effect') injectStyle();
        else if (r.key === 'danmaku') applyDanmaku();
        else if (r.key === 'noChat') applyNoChat();
        else { restoreAll(); purge(document); }
      });
      lab.appendChild(cb);
      lab.appendChild(document.createTextNode(r.label));
      box.appendChild(lab);
    });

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
    expandChat();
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

  function observe() {
    var mo = new MutationObserver(function (muts) {
      if (!ENABLED) return;
      var needLayout = false;
      for (var i = 0; i < muts.length; i++) {
        var added = muts[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1) continue;
          if (/webcast-chatroom|live-room-audience|OperatingBarPlugin|ShortTouch|GiftTray/.test((n.className || '').toString())) {
            needLayout = true;
          }
          purge(n);
        }
      }
      if (needLayout) scheduleApply();
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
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
    purge(document);
    applyDanmaku();
    hideGiftDom();
  }, 3000);
})();
