// 订单确认与结果页
const app = getApp();
const db = wx.cloud.database();
const util = require('../../utils/util.js');

Page({
  data: {
    cart: {},
    cartList: [],
    cartTotal: 0,
    discount: 0,
    discountText: '',
    remark: '',
    orderNo: '',
    pickupNo: '',
    pickupMethod: 'dine',   // dine: 堂食, self: 自取
    orderStatus: 'confirm', // confirm: 确认订单, success: 下单成功
    enablePay: false,
    submitting: false       // 防止重复提交
  },

  onLoad: function () {
    const cart = wx.getStorageSync('cart');
    const cartTotal = wx.getStorageSync('cartTotal');
    const discount = wx.getStorageSync('discount') || 0;
    const discountText = wx.getStorageSync('discountText') || '';

    if (!cart || Object.keys(cart).length === 0) {
      wx.switchTab({ url: '/pages/menu/index' });
      return;
    }

    const cartList = Object.values(cart);
    this.setData({ cart, cartList, cartTotal, discount, discountText });
    this.loadPaySetting();
  },

  // 选择取餐方式
  selectPickup: function (e) {
    const method = e.currentTarget.dataset.method;
    this.setData({ pickupMethod: method });
  },

  // 加载支付设置
  loadPaySetting: async function () {
    try {
      const res = await db.collection('shops').limit(1).get();
      if (res.data.length > 0) {
        this.setData({ enablePay: res.data[0].enablePay || false });
      }
    } catch (err) {
      console.error('加载支付设置失败', err);
    }
  },

  // 输入备注
  onRemarkInput: function (e) {
    this.setData({ remark: e.detail.value });
  },

  // 提交订单
  submitOrder: async function () {
    if (this.data.submitting) return;

    // 先订阅通知
    await this.subscribeUserNotify();
    this.doSubmitOrder();
  },

  // 用户订阅订单通知
  subscribeUserNotify: function () {
    return new Promise((resolve) => {
      db.collection('shops').limit(1).get().then(res => {
        if (res.data.length > 0 && res.data[0].userNotifyTemplateId) {
          const templateId = res.data[0].userNotifyTemplateId;
          wx.requestSubscribeMessage({
            tmplIds: [templateId],
            complete: () => resolve()
          });
        } else {
          resolve();
        }
      }).catch(() => resolve());
    });
  },

  // 执行下单（通过云函数，包含原子库存扣减）
  doSubmitOrder: async function () {
    this.setData({ submitting: true });
    util.showLoading('提交订单中...');

    try {
      // 等待openid
      await app.waitForOpenid();

      // 准备订单商品数据
      const items = this.data.cartList.map(item => ({
        productId: item.productId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        specName: item.specName || '',
        image: item.image || ''
      }));

      // 调用云函数创建订单（含库存原子扣减）
      const res = await wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'create',
          items,
          totalPrice: this.data.cartTotal,
          discount: this.data.discount,
          discountText: this.data.discountText,
          remark: this.data.remark,
          pickupMethod: this.data.pickupMethod
        }
      });

      util.hideLoading();

      if (res.result && res.result.success) {
        const { orderNo, pickupNo } = res.result;

        // 处理支付
        if (this.data.enablePay) {
          this.handlePayment(orderNo, pickupNo);
        } else {
          this.showSuccess(orderNo, pickupNo);
        }
      } else {
        this.setData({ submitting: false });
        wx.showModal({
          title: '下单失败',
          content: res.result?.errMsg || '请稍后重试',
          showCancel: false
        });
      }
    } catch (err) {
      util.hideLoading();
      this.setData({ submitting: false });
      console.error('下单失败', err);
      wx.showModal({
        title: '下单失败',
        content: '网络错误，请稍后重试',
        showCancel: false
      });
    }
  },

  // 处理支付
  handlePayment: function (orderNo, pickupNo) {
    // 微信支付（预留接口）
    wx.showModal({
      title: '提示',
      content: '在线支付暂不可用，请到店付款',
      showCancel: false,
      success: () => {
        this.showSuccess(orderNo, pickupNo);
      }
    });
  },

  // 显示下单成功
  showSuccess: function (orderNo, pickupNo) {
    // 清空购物车
    wx.removeStorageSync('cart');
    wx.removeStorageSync('cartTotal');
    wx.removeStorageSync('discount');
    wx.removeStorageSync('discountText');
    app.globalData.cart = {};
    app.globalData.cartTotal = 0;

    this.setData({
      orderStatus: 'success',
      orderNo: orderNo,
      pickupNo: pickupNo,
      submitting: false
    });
    wx.setNavigationBarTitle({ title: '下单成功' });
  },

  // 继续点餐
  goBack: function () {
    wx.reLaunch({ url: '/pages/menu/index' });
  },

  // 查看订单
  viewOrders: function () {
    wx.switchTab({ url: '/pages/myorders/index' });
  }
});
