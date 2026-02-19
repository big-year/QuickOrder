// app.js
const config = require('./utils/config.js');

App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error("请使用 2.2.3 或以上的基础库以使用云能力");
    } else {
      wx.cloud.init({
        env: config.CLOUD_ENV,
        traceUser: true,
      });
    }
    // 获取用户openid
    this.getOpenid();
  },

  globalData: {
    env: config.CLOUD_ENV,
    openid: null,
    isOwner: false,
    shopInfo: null,
    cart: {},
    cartTotal: 0,
    reorderCart: null,
    openidReady: false,  // openid是否已获取
    openidCallbacks: []  // 等待openid的回调
  },

  // 获取openid并判断身份
  getOpenid: function () {
    const that = this;
    wx.cloud.callFunction({
      name: 'login',
      success: res => {
        that.globalData.openid = res.result.openid;
        that.globalData.openidReady = true;
        // 执行等待中的回调
        that.globalData.openidCallbacks.forEach(cb => cb(res.result.openid));
        that.globalData.openidCallbacks = [];
        // 检查是否是老板（通过云函数，不暴露敏感信息）
        that.checkOwner();
      },
      fail: err => {
        console.error('获取openid失败', err);
        that.globalData.openidReady = true;
        that.globalData.openidCallbacks.forEach(cb => cb(null));
        that.globalData.openidCallbacks = [];
      }
    });
  },

  // 等待openid就绪
  waitForOpenid: function () {
    return new Promise((resolve) => {
      if (this.globalData.openidReady) {
        resolve(this.globalData.openid);
      } else {
        this.globalData.openidCallbacks.push(resolve);
      }
    });
  },

  // 检查是否是老板（通过云函数安全验证）
  checkOwner: function () {
    const that = this;
    wx.cloud.callFunction({
      name: 'auth',
      data: { action: 'checkShop' }
    }).then(res => {
      if (res.result && res.result.success && res.result.isOwner) {
        that.globalData.isOwner = true;
      }
    }).catch(err => {
      console.error('检查身份失败', err);
    });
  }
});
