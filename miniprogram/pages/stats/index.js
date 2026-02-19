// 数据分析页
const db = wx.cloud.database();
const _ = db.command;

Page({
  data: {
    dateRange: 'today',  // today/week/month/all
    stats: {
      orderCount: 0,
      totalAmount: 0,
      avgAmount: 0,
      productCount: 0
    },
    salesRank: [],
    dailyData: [],
    orders: []  // 保存订单数据用于导出
  },

  onLoad: function () {
    this.loadStats();
  },

  onShow: function () {
    this.loadStats();
  },

  // 切换日期范围
  switchRange: function (e) {
    const range = e.currentTarget.dataset.range;
    this.setData({ dateRange: range });
    this.loadStats();
  },

  // 加载统计数据
  loadStats: async function () {
    const range = this.data.dateRange;
    let startDate = null;

    if (range === 'today') {
      startDate = new Date();
      startDate.setHours(0, 0, 0, 0);
    } else if (range === 'week') {
      startDate = new Date();
      startDate.setDate(startDate.getDate() - 6);
      startDate.setHours(0, 0, 0, 0);
    } else if (range === 'month') {
      startDate = new Date();
      startDate.setDate(startDate.getDate() - 29);
      startDate.setHours(0, 0, 0, 0);
    }

    let query = { status: 1 };  // 已完成的订单
    if (startDate) {
      query.createTime = _.gte(startDate);
    }

    try {
      // 获取总数
      const countRes = await db.collection('orders').where(query).count();
      const total = countRes.total;

      // 分批获取所有数据
      const batchSize = 20;
      const batchTimes = Math.ceil(total / batchSize);
      let allOrders = [];

      for (let i = 0; i < batchTimes; i++) {
        const res = await db.collection('orders')
          .where(query)
          .orderBy('createTime', 'desc')
          .skip(i * batchSize)
          .limit(batchSize)
          .get();
        allOrders = allOrders.concat(res.data);
      }

      this.setData({ orders: allOrders });
      this.calculateStats(allOrders);
      this.calculateSalesRank(allOrders);
      this.calculateDailyData(allOrders);
    } catch (err) {
      console.error('加载统计数据失败', err);
    }
  },

  // 计算统计数据
  calculateStats: function (orders) {
    let totalAmount = 0;
    let productCount = 0;

    orders.forEach(order => {
      totalAmount += order.totalPrice || 0;
      (order.items || []).forEach(item => {
        productCount += item.quantity;
      });
    });

    const avgAmount = orders.length > 0 ? (totalAmount / orders.length).toFixed(2) : 0;

    this.setData({
      stats: {
        orderCount: orders.length,
        totalAmount: totalAmount.toFixed(2),
        avgAmount: avgAmount,
        productCount: productCount
      }
    });
  },

  // 计算销量排行
  calculateSalesRank: function (orders) {
    const productSales = {};

    orders.forEach(order => {
      (order.items || []).forEach(item => {
        const key = item.name;
        if (!productSales[key]) {
          productSales[key] = { name: item.name, quantity: 0, amount: 0 };
        }
        productSales[key].quantity += item.quantity;
        productSales[key].amount += item.price * item.quantity;
      });
    });

    const salesRank = Object.values(productSales).sort((a, b) => b.quantity - a.quantity);
    this.setData({ salesRank: salesRank.slice(0, 10) });
  },

  // 计算每日数据
  calculateDailyData: function (orders) {
    const dailyMap = {};

    orders.forEach(order => {
      const date = new Date(order.createTime);
      const key = (date.getMonth() + 1) + '/' + date.getDate();
      if (!dailyMap[key]) {
        dailyMap[key] = { date: key, count: 0, amount: 0 };
      }
      dailyMap[key].count++;
      dailyMap[key].amount += order.totalPrice || 0;
    });

    const dailyData = Object.values(dailyMap).sort((a, b) => {
      return new Date('2024/' + a.date) - new Date('2024/' + b.date);
    });

    this.setData({ dailyData: dailyData.slice(-7) });
  },

  // 导出数据
  exportData: function () {
    const orders = this.data.orders;
    if (orders.length === 0) {
      wx.showToast({ title: '暂无数据', icon: 'none' });
      return;
    }

    // 生成CSV内容
    let csv = '订单号,时间,商品,金额,状态\n';
    orders.forEach(order => {
      const date = new Date(order.createTime);
      const timeStr = date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate() + ' ' +
        date.getHours().toString().padStart(2, '0') + ':' + date.getMinutes().toString().padStart(2, '0');
      const items = (order.items || []).map(i => i.name + 'x' + i.quantity).join(';');
      const status = order.status === 1 ? '已完成' : '制作中';
      csv += `${order.orderNo || order._id},${timeStr},"${items}",${order.totalPrice},${status}\n`;
    });

    // 复制到剪贴板
    wx.setClipboardData({
      data: csv,
      success: () => {
        wx.showModal({
          title: '导出成功',
          content: '数据已复制到剪贴板，可粘贴到Excel或WPS中',
          showCancel: false
        });
      }
    });
  },

  // 导航（改用 navigateTo）
  goOrders: function () {
    wx.navigateTo({ url: '/pages/admin/index' });
  },
  goProducts: function () {
    wx.navigateTo({ url: '/pages/products/index' });
  },
  goSettings: function () {
    wx.navigateTo({ url: '/pages/settings/index' });
  }
});
