// 我的订单页
const app = getApp();
const db = wx.cloud.database();
const util = require('../../utils/util.js');
const config = require('../../utils/config.js');

Page({
  data: {
    orders: [],
    loading: true,
    loadingMore: false,
    hasMore: true,
    showRatingModal: false,
    ratingOrderId: '',
    ratingValue: 3,          // 默认好评
    ratingComment: ''        // 评价内容
  },

  pageSize: config.PAGE_SIZE,
  lastOrder: null,           // 分页游标

  onLoad: function () {
    this.loadOrders();
  },

  onShow: function () {
    // 如果已有数据，只刷新不重置
    if (this.data.orders.length > 0) {
      this.refreshOrders();
    }
  },

  // 加载订单（首次）
  loadOrders: async function () {
    this.setData({ loading: true, hasMore: true });
    this.lastOrder = null;

    await app.waitForOpenid();
    if (!app.globalData.openid) {
      this.setData({ loading: false });
      return;
    }

    try {
      const res = await db.collection('orders')
        .where({ customerOpenid: app.globalData.openid })
        .orderBy('createTime', 'desc')
        .limit(this.pageSize)
        .get();

      const orders = this.formatOrders(res.data);
      this.lastOrder = res.data.length > 0 ? res.data[res.data.length - 1] : null;

      this.setData({
        orders,
        loading: false,
        hasMore: res.data.length >= this.pageSize
      });

      this.loadQueueInfo(orders);
    } catch (err) {
      console.error('加载订单失败', err);
      this.setData({ loading: false });
      util.showError('加载失败');
    }
  },

  // 刷新订单（保持当前数量）
  refreshOrders: async function () {
    if (!app.globalData.openid) return;

    try {
      const count = Math.max(this.data.orders.length, this.pageSize);
      const res = await db.collection('orders')
        .where({ customerOpenid: app.globalData.openid })
        .orderBy('createTime', 'desc')
        .limit(count)
        .get();

      const orders = this.formatOrders(res.data);
      this.lastOrder = res.data.length > 0 ? res.data[res.data.length - 1] : null;

      this.setData({ orders });
      this.loadQueueInfo(orders);
    } catch (err) {
      console.error('刷新订单失败', err);
    }
  },

  // 加载更多
  loadMore: async function () {
    if (this.data.loadingMore || !this.data.hasMore || !this.lastOrder) return;

    this.setData({ loadingMore: true });

    try {
      const res = await db.collection('orders')
        .where({
          customerOpenid: app.globalData.openid,
          createTime: db.command.lt(this.lastOrder.createTime)
        })
        .orderBy('createTime', 'desc')
        .limit(this.pageSize)
        .get();

      if (res.data.length > 0) {
        const newOrders = this.formatOrders(res.data);
        this.lastOrder = res.data[res.data.length - 1];

        this.setData({
          orders: [...this.data.orders, ...newOrders],
          loadingMore: false,
          hasMore: res.data.length >= this.pageSize
        });
      } else {
        this.setData({ loadingMore: false, hasMore: false });
      }
    } catch (err) {
      console.error('加载更多失败', err);
      this.setData({ loadingMore: false });
    }
  },

  // 格式化订单数据
  formatOrders: function (data) {
    return data.map(item => {
      item.dateStr = util.formatDate(item.createTime, 'M/D HH:mm');
      item.pickupNo = item.pickupNo || (item.orderNo ? item.orderNo.slice(-3) : '--');
      item.statusText = item.status === 0 ? '制作中' : '已完成';
      item.itemsText = item.items.map(i => i.name + '×' + i.quantity).join('、');
      item.canRate = item.status === 1 && !item.rating;  // 已完成且未评价
      return item;
    });
  },

  // 加载排队信息
  loadQueueInfo: async function (orders) {
    const pendingOrders = orders.filter(o => o.status === 0);
    if (pendingOrders.length === 0) return;

    try {
      const res = await wx.cloud.callFunction({
        name: 'order',
        data: { action: 'getQueueInfo' }
      });

      if (res.result && res.result.success) {
        const allPending = res.result.pendingOrders;
        const updatedOrders = this.data.orders.map(order => {
          if (order.status === 0) {
            const index = allPending.findIndex(o => o._id === order._id);
            order.queueCount = index >= 0 ? index : 0;
          }
          return order;
        });
        this.setData({ orders: updatedOrders });
      }
    } catch (err) {
      console.error('加载排队信息失败', err);
    }
  },

  // 下拉刷新
  onPullDownRefresh: function () {
    this.loadOrders().then(() => {
      wx.stopPullDownRefresh();
    });
  },

  // 触底加载更多
  onReachBottom: function () {
    this.loadMore();
  },

  // 再来一单
  reorder: function (e) {
    const order = e.currentTarget.dataset.order;
    const cart = {};

    (order.items || []).forEach(item => {
      const key = item.productId + (item.specName || '');
      cart[key] = {
        productId: item.productId,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        specName: item.specName || '',
        image: item.image || ''
      };
    });

    app.globalData.reorderCart = cart;
    wx.switchTab({ url: '/pages/menu/index' });
  },

  // 显示评价弹窗
  showRating: function (e) {
    const id = e.currentTarget.dataset.id;
    this.setData({
      showRatingModal: true,
      ratingOrderId: id,
      ratingValue: 3,
      ratingComment: ''
    });
  },

  // 关闭评价弹窗
  closeRating: function () {
    this.setData({
      showRatingModal: false,
      ratingOrderId: '',
      ratingComment: ''
    });
  },

  // 选择评分
  selectRating: function (e) {
    const value = e.currentTarget.dataset.value;
    this.setData({ ratingValue: value });
  },

  // 输入评价内容
  onCommentInput: function (e) {
    this.setData({ ratingComment: e.detail.value });
  },

  // 提交评价
  submitRating: async function () {
    const { ratingOrderId, ratingValue, ratingComment } = this.data;

    util.showLoading('提交中...');

    try {
      const res = await wx.cloud.callFunction({
        name: 'order',
        data: {
          action: 'update',
          orderId: ratingOrderId,
          data: {
            rating: ratingValue,
            ratingComment: ratingComment,
            ratingTime: new Date()
          }
        }
      });

      util.hideLoading();

      if (res.result && res.result.success) {
        util.showSuccess('感谢评价');
        this.closeRating();
        this.refreshOrders();
      } else {
        util.showError('评价失败');
      }
    } catch (err) {
      util.hideLoading();
      util.showError('评价失败');
    }
  }
});
