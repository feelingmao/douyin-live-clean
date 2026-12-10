# 抖音直播净化 · 极简版

一个 Tampermonkey / 篡改猴 用户脚本，把抖音网页版直播间收拾干净：**只留「直播画面 + 弹幕 + 播放器自带的控制条 + 右侧评论区」**。

适用于任意抖音直播间，不是针对某个房间写死的。

## 效果

- 直播画面铺满左侧整列，不裁切（`object-fit: contain`）
- 顶部标题栏（主播名、关注、人气榜）整条移除
- 在线观众面板移除，评论区自动撑满右栏
- 底部那条 88px 的礼物运营栏整条移除 —— 它原本浮在画面上，正好压住播放器自带的**画质 / 全屏 / 音量**按钮，去掉后这些按钮恢复正常
- 礼物特效层、礼物展馆角标、赠送 / 充值 / 更多礼物按钮全部隐藏
- **左下角漂浮的送礼弹窗**（`#GiftTrayLayout`，从左边滑进来那条「某某 送出 粉丝团灯牌 ×1」）连带礼物特效、礼物菜单整层摘掉
- **弹幕里的礼物 / 福袋文案过滤不了**：抖音网页版的弹幕是 WebGL 纹理绘制（文字不进 DOM，也不经过 `fillText`），逐条文字拦截在技术上不成立。想画面完全干净，把「保留弹幕」关掉即可整层隐藏
- 评论区始终钉在最新一条，新评论进来列表不抖、不上下跳
- 画面左上角的「福袋」挂件和它的倒计时移除
- 画面右下角「做任务得奖励」宝箱挂件移除
- 输入框上方那条轮播提示（「某某 来了」那种横条）整行移除，评论区多回一行高度
- 评论区里带红色「管」字角标（管理员）的评论整条隐藏
- 评论区可以用右侧小箭头 `›` / `‹` 向右收起、再展开；收起后画面自动吃满整宽

## 六个开关 + 自定义屏蔽词（页面右上角 ⚙）

| 开关 | 默认状态 | 说明 |
| --- | --- | --- |
| 屏蔽送礼信息 | 开 | 过滤评论区里的送礼消息（礼物弹窗本身不管开关，永远隐藏） |
| 屏蔽福袋口令 | 关 | 过滤评论区「福袋口令 / 口令是 …」这类文案 |
| 屏蔽礼物特效 | 开 | 隐藏 `#GiftEffectLayout`、礼物面板与特效动画 |
| 保留弹幕 | 开 | 弹幕整块 canvas，只能整层开 / 关（WebGL 绘制，做不到按词过滤） |
| 隐藏评论区 | 关 | 连右栏一起收掉；平时用箭头收起就够了 |
| 屏蔽后保留空位(不跳) | 关 | 屏蔽一条评论时保留它的高度（`visibility:hidden`），列表位置完全不动；代价是屏蔽处留一行空白。嫌评论区「频闪」就打开这个 |

齿轮面板底部还有一个**屏蔽词**输入框：一行一个，也能用逗号 / 顿号 / 空格分隔，多个词一起生效，改完 300 毫秒自动保存。命中屏蔽词的**评论区消息整条隐藏**（弹幕是 WebGL 整层绘制，无法按词过滤，只能整层关）。

匹配规则说清楚一点：

- 不是完全匹配，是**包含即屏蔽**。填「广告」会连「发广告的滚」一起挡掉，不需要整句一致
- 分隔符中英文都认：`,` 和 `，` 等价，`、` `;` `；` 和空格、换行也行
- 不分大小写
- 清空输入框，被挡的评论会立刻放回来

配置存在 `localStorage`（键名 `dyCleanCfg5`），按「浏览器 + 域名」保存，下次进直播间保持。把开关打开时，之前被隐藏的评论会自动放回来。

## 快捷键

`Ctrl + Alt + G`：一键停用 / 恢复整份脚本的样式（调试或临时看原版用）。

## 安装

1. 先装 [Tampermonkey](https://www.tampermonkey.net/)（Chrome / Edge / 夸克等 Chromium 内核浏览器均可）
2. 点开安装链接：
   ```
   https://raw.githubusercontent.com/feelingmao/douyin-live-clean/main/dist/douyin-live-clean.user.js
   ```
3. 在「安装用户脚本」页点**安装**，然后打开任意抖音直播间刷新即可

## 兼容性

- 需要 Chromium 105 及以上（用到 CSS `:has()`）；实测夸克、Chrome、Edge 正常
- 只改样式与 DOM，**不发任何网络请求、不读登录态、不碰账号数据**
- `@match` 覆盖：`live.douyin.com/*`、`www.douyin.com/follow/live/*`、`www.douyin.com/live/*`

## 结构

```
dist/douyin-live-clean.user.js   # 唯一产物，直接装这个
CHANGELOG.md                     # 更新日志
LICENSE                          # MIT
```

## 原理速记（抖音改版时照这个补锚点）

| 要处理的东西 | 锚点 |
| --- | --- |
| 顶部标题栏 | `#room_info_bar` |
| 在线观众 | `[data-e2e="live-room-audience"]` |
| 礼物运营栏（88px） | `[class*="OperatingBarPluginContainer"]` |
| 福袋挂件 | `.ShortTouchContainer` 里含 `.redpacket` |
| 礼物特效 / 托盘 | `#GiftEffectLayout`、`#GiftTrayLayout`、`#GiftMenuLayout`、`[class*="GiftEffectPlugin"]` |
| 弹幕层 | `#DanmakuLayout` → `div[class*="CanvasDanmakuPlugin"]` → `canvas`（内容在 canvas 里，DOM 无文字） |
| 评论区 / 单条评论 | `.webcast-chatroom`、`.webcast-chatroom___item` |
| 评论滚动容器 | `.webcast-chatroom` 里的 `div.S3vewJ9R`（原生 `overflow-y:auto`，钉底就改它的 `scrollTop`） |
| 输入框上方轮播提示 | 同样叫 `.webcast-chatroom___list`，但只有 30 多像素高（主列表几百像素高），按高度区分 |
| 做任务宝箱 | 按文字「做任务 / 宝箱 / 去完成」向上找 ≤4 层容器 |

关键点：**别去动包着 `video` 的那几层祖先的定位**，否则整页排版会崩；需要动的是运营栏那一层。播放器的每个覆盖层都是 `div` + 固定 id（`ServiceCenterLayout`、`PlayerControlLayout`、`LikeLayout`、`DanmakuLayout`、`ShortTouchLayout` …），按 id 摘层比按哈希类名稳。

## 已知限制

- 抖音前端一改版、换了选择器就会失效，需要按上表补锚点
- 管理员「管」角标如果改成图片渲染且没有 alt / class 线索，会漏判；**弹幕里的管理员发言过滤不了**——弹幕整层是 canvas 画的，认不出哪条是谁说的
- **弹幕无法按词过滤**（2026-12 实测）：弹幕已改成 WebGL 纹理 / SDF 字体图集绘制，`CanvasRenderingContext2D.fillText` 全程只被调用 12 次且全是字体度量串，`OffscreenCanvas` 一次没调，DOM 里也没有单条弹幕节点。结论是只能整层开关，做不到逐条拦截
- 收起评论区后视频两侧会留黑边——`contain` 保画面的必然结果

## License

MIT。仅供个人美化使用，请遵守抖音用户协议。
