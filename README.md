# 扫码点餐小程序

一个基于微信云开发的扫码点餐小程序，适合小餐馆、奶茶店、快餐店等小型餐饮商家使用。

## 功能特性

### 顾客端
- 扫码即点餐，无需下载APP
- 商品规格自由搭配（如加鸡蛋×2）
- 购物车实时计算价格
- 堂食/自取两种取餐方式
- 取餐号实时显示
- 历史订单查看，支持再来一单
- 订单评价（好评/一般/差评）

### 营销功能
- 满减活动（如满30减5）
- 第二份半价
- 新用户首单优惠

### 老板后台
- 一键开店/打烊
- 实时订单提醒（声音通知）
- 订单管理（待处理/已完成）
- 商品管理（上下架、库存、规格、排序）
- 数据统计（今日/7天/30天/全部）
- 销量排行榜
- 数据导出
- 店铺设置（名称、公告、Logo）
- 密码保护管理后台

## 技术栈

- 前端：微信小程序原生开发
- 后端：微信云开发
- 数据库：云数据库（MongoDB）

## 项目结构

```
├── miniprogram/          # 小程序前端
│   ├── pages/
│   │   ├── menu/         # 点餐页（首页）
│   │   ├── order/        # 订单确认页
│   │   ├── myorders/     # 我的订单
│   │   ├── profile/      # 个人中心
│   │   ├── admin/        # 老板后台-订单
│   │   ├── products/     # 老板后台-商品管理
│   │   ├── stats/        # 老板后台-数据统计
│   │   ├── settings/     # 老板后台-设置
│   │   └── bind/         # 老板绑定验证
│   ├── utils/            # 工具函数
│   └── assets/           # 静态资源
├── cloudfunctions/       # 云函数
│   ├── login/            # 登录获取openid
│   ├── auth/             # 身份验证
│   └── order/            # 订单相关操作
└── docs/                 # 文档
```

## 快速开始

### 1. 准备工作

- 注册微信小程序账号
- 下载微信开发者工具

### 2. 导入项目

1. 打开微信开发者工具
2. 导入项目，选择本项目目录
3. 填入你的小程序 AppID

### 3. 开通云开发

1. 点击开发者工具左上角「云开发」
2. 开通云开发，创建环境
3. 记住环境ID

### 4. 配置云环境

修改 `miniprogram/utils/config.js`：

```javascript
module.exports = {
  CLOUD_ENV: '你的云环境ID',
  // ...
}
```

修改 `miniprogram/app.js` 中的云环境ID：

```javascript
wx.cloud.init({
  env: '你的云环境ID'
})
```

### 5. 部署云函数

右键点击 `cloudfunctions` 下的每个文件夹，选择「上传并部署：云端安装依赖」：

- login
- auth
- order

### 6. 初始化数据库

在云开发控制台创建以下集合：

- `shops` - 店铺信息
- `products` - 商品
- `orders` - 订单

### 7. 运行项目

点击编译，首次进入会引导创建店铺。

## 数据库结构

### shops（店铺）

```javascript
{
  name: "店铺名称",
  password: "管理密码(加密)",
  ownerOpenid: "老板openid",
  isOpen: true,
  announcement: "店铺公告",
  logo: "logo图片",
  promo: {
    fullReduce: { enabled: true, full: 30, reduce: 5 },
    secondHalf: { enabled: false },
    newUser: { enabled: true, discount: 3 }
  }
}
```

### products（商品）

```javascript
{
  name: "商品名称",
  price: 10,
  image: "图片",
  status: 1,        // 1上架 0下架
  stock: -1,        // -1无限库存
  sort: 1,
  specs: [          // 规格
    { name: "加鸡蛋", price: 1 }
  ]
}
```

### orders（订单）

```javascript
{
  orderNo: "订单号",
  pickupNo: "001",  // 取餐号
  customerOpenid: "顾客openid",
  items: [...],
  totalPrice: 20,
  status: 0,        // 0待处理 1已完成
  pickupMethod: "dine", // dine堂食 self自取
  remark: "备注",
  createTime: Date
}
```

## 截图预览

（可自行添加截图）

## 常见问题

### 图片无法显示？

云存储权限问题，项目已通过云函数转链解决，确保 `order` 云函数已部署。

### 下单失败 unknown action？

云函数未部署或版本过旧，重新部署 `order` 云函数。

## 开源协议

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request。
