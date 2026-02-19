// 老板绑定验证页
const app = getApp();

Page({
  data: {
    hasShop: false,
    shopName: '',
    password: '',
    newShopName: '',
    loading: true
  },

  onLoad: function () {
    this.checkShop();
  },

  // 检查是否已有店铺（通过云函数，不暴露敏感信息）
  checkShop: function () {
    this.setData({ loading: true });
    wx.cloud.callFunction({
      name: 'auth',
      data: { action: 'checkShop' }
    }).then(res => {
      if (res.result && res.result.success) {
        this.setData({
          hasShop: res.result.hasShop,
          shopName: res.result.shopName || '',
          loading: false
        });

        // 如果已经是老板，直接跳转
        if (res.result.isOwner) {
          app.globalData.isOwner = true;
          wx.redirectTo({ url: '/pages/admin/index' });
        }
      } else {
        this.setData({ loading: false });
      }
    }).catch(() => {
      this.setData({ loading: false });
    });
  },

  // 输入密码
  onPasswordInput: function (e) {
    this.setData({ password: e.detail.value });
  },

  // 输入店铺名称
  onShopNameInput: function (e) {
    this.setData({ newShopName: e.detail.value });
  },

  // 验证密码（通过云函数）
  verifyPassword: function () {
    if (!this.data.password) {
      wx.showToast({ title: '请输入密码', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '验证中...' });
    wx.cloud.callFunction({
      name: 'auth',
      data: {
        action: 'verify',
        password: this.data.password
      }
    }).then(res => {
      wx.hideLoading();
      if (res.result && res.result.success) {
        app.globalData.isOwner = true;
        wx.showToast({ title: '验证成功', icon: 'success' });
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/admin/index' });
        }, 1000);
      } else {
        wx.showToast({
          title: res.result?.message || '验证失败',
          icon: 'none'
        });
      }
    }).catch(err => {
      wx.hideLoading();
      wx.showToast({ title: '验证失败', icon: 'none' });
    });
  },

  // 创建店铺（通过云函数）
  createShop: function () {
    if (!this.data.newShopName) {
      wx.showToast({ title: '请输入店铺名称', icon: 'none' });
      return;
    }
    if (!this.data.password) {
      wx.showToast({ title: '请设置管理密码', icon: 'none' });
      return;
    }
    if (this.data.password.length < 4) {
      wx.showToast({ title: '密码至少4位', icon: 'none' });
      return;
    }

    wx.showLoading({ title: '创建中...' });
    wx.cloud.callFunction({
      name: 'auth',
      data: {
        action: 'createShop',
        shopName: this.data.newShopName,
        password: this.data.password
      }
    }).then(res => {
      wx.hideLoading();
      if (res.result && res.result.success) {
        app.globalData.isOwner = true;
        wx.showToast({ title: '创建成功', icon: 'success' });
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/admin/index' });
        }, 1000);
      } else {
        wx.showModal({
          title: '创建失败',
          content: res.result?.message || '请稍后重试',
          showCancel: false
        });
      }
    }).catch(err => {
      wx.hideLoading();
      wx.showModal({
        title: '创建失败',
        content: '网络错误，请稍后重试',
        showCancel: false
      });
    });
  }
});
