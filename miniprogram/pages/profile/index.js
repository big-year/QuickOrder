// 我的页面
const app = getApp();
const db = wx.cloud.database();

Page({
  data: {
    shopInfo: null,
    orderCount: 0,
    isOwner: false
  },

  onLoad: function () {
    this.loadShopInfo();
    this.loadOrderCount();
  },

  onShow: function () {
    this.loadOrderCount();
    // 更新老板状态
    this.setData({ isOwner: app.globalData.isOwner });
  },

  loadShopInfo: function () {
    db.collection('shops').limit(1).get().then(res => {
      if (res.data.length > 0) {
        this.setData({ shopInfo: res.data[0] });
      }
    });
  },

  loadOrderCount: async function () {
    await app.waitForOpenid();
    if (!app.globalData.openid) return;

    db.collection('orders')
      .where({ customerOpenid: app.globalData.openid })
      .count()
      .then(res => {
        this.setData({ orderCount: res.total });
      });
  },

  // 跳转订单
  goOrders: function () {
    wx.switchTab({ url: '/pages/myorders/index' });
  },

  // 联系商家
  contactShop: function () {
    const phone = this.data.shopInfo?.phone;
    if (phone) {
      wx.makePhoneCall({ phoneNumber: phone });
    } else {
      wx.showToast({ title: '商家未设置电话', icon: 'none' });
    }
  },

  // 跳转老板后台
  goAdmin: function () {
    if (app.globalData.isOwner) {
      wx.navigateTo({ url: '/pages/admin/index' });
    } else {
      wx.navigateTo({ url: '/pages/bind/index' });
    }
  }
});
