// 全局配置常量

module.exports = {
  // 云环境ID（替换为你自己的）
  CLOUD_ENV: 'your-cloud-env-id',

  // 分页配置
  PAGE_SIZE: 20,

  // 轮询间隔（毫秒）
  REFRESH_INTERVAL: 15000,  // 15秒，减少云函数调用

  // 订单状态
  ORDER_STATUS: {
    PENDING: 0,    // 待处理/制作中
    COMPLETED: 1   // 已完成
  },

  // 支付状态
  PAY_STATUS: {
    UNPAID: 0,     // 待付款
    PAID: 1        // 已付款
  },

  // 商品状态
  PRODUCT_STATUS: {
    OFF: 0,        // 下架
    ON: 1          // 上架
  },

  // 取餐方式
  PICKUP_METHOD: {
    SELF: 'self',  // 到店自取
    DINE: 'dine'   // 堂食
  },

  // 评价类型
  RATING: {
    BAD: 1,        // 差评
    NORMAL: 2,     // 一般
    GOOD: 3        // 好评
  },

  // 默认图片
  DEFAULT_IMAGE: '/images/default.png',

  // 库存无限标识
  STOCK_UNLIMITED: -1
};
