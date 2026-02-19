// 店铺设置页
const app = getApp();
const db = wx.cloud.database();
const util = require('../../utils/util.js');

Page({
  data: {
    shopName: '',
    shopId: '',
    enablePay: false,
    mchId: '',
    newOrderSound: true,
    autoRefresh: true,
    phone: '',
    address: '',
    license: '',
    foodLicense: '',
    logo: '',
    announcement: '',
    notifyTemplateId: '',
    userNotifyTemplateId: '',
    notifyEnabled: false,
    notifyCount: 0,
    dayChangeTime: '04:00',
    promo: {
      fullReduce: { enabled: false, threshold: 20, discount: 2 },
      secondHalf: { enabled: false },
      newUser: { enabled: false, discount: 3 }
    },
    // 修改密码
    showPasswordModal: false,
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  },

  onLoad: function () {
    this.loadShopInfo();
  },

  // 加载店铺信息
  loadShopInfo: async function () {
    try {
      const res = await db.collection('shops').limit(1).get();
      if (res.data.length > 0) {
        const shop = res.data[0];

        // 转换云存储图片
        const convertedShop = await util.convertCloudFiles(shop, ['logo', 'license', 'foodLicense']);

        this.setData({
          shopId: shop._id,
          shopName: shop.name,
          enablePay: shop.enablePay || false,
          mchId: shop.mchId || '',
          newOrderSound: shop.newOrderSound !== false,
          autoRefresh: shop.autoRefresh !== false,
          phone: shop.phone || '',
          address: shop.address || '',
          license: convertedShop.license || '',
          foodLicense: convertedShop.foodLicense || '',
          logo: convertedShop.logo || '',
          announcement: shop.announcement || '',
          notifyTemplateId: shop.notifyTemplateId || '',
          userNotifyTemplateId: shop.userNotifyTemplateId || '',
          notifyEnabled: shop.notifyEnabled || false,
          notifyCount: shop.notifyCount || 0,
          dayChangeTime: shop.dayChangeTime || '04:00',
          promo: shop.promo || {
            fullReduce: { enabled: false, threshold: 20, discount: 2 },
            secondHalf: { enabled: false },
            newUser: { enabled: false, discount: 3 }
          }
        });
      }
    } catch (err) {
      console.error('加载店铺信息失败', err);
      util.showError('加载失败');
    }
  },

  // 输入处理
  onNameInput: function (e) {
    this.setData({ shopName: e.detail.value });
  },

  onPhoneInput: function (e) {
    this.setData({ phone: e.detail.value });
  },

  onAddressInput: function (e) {
    this.setData({ address: e.detail.value });
  },

  onAnnouncementInput: function (e) {
    this.setData({ announcement: e.detail.value });
  },

  onNotifyTemplateInput: function (e) {
    this.setData({ notifyTemplateId: e.detail.value });
  },

  onUserNotifyTemplateInput: function (e) {
    this.setData({ userNotifyTemplateId: e.detail.value });
  },

  onDayChangeTimeInput: function (e) {
    this.setData({ dayChangeTime: e.detail.value });
  },

  // 开关切换
  toggleSound: function () {
    this.setData({ newOrderSound: !this.data.newOrderSound });
  },

  toggleAutoRefresh: function () {
    this.setData({ autoRefresh: !this.data.autoRefresh });
  },

  togglePay: function () {
    this.setData({ enablePay: !this.data.enablePay });
  },

  // 营销活动开关
  togglePromo: function (e) {
    const type = e.currentTarget.dataset.type;
    const key = `promo.${type}.enabled`;
    this.setData({ [key]: !this.data.promo[type].enabled });
  },

  // 营销活动输入
  onPromoInput: function (e) {
    const type = e.currentTarget.dataset.type;
    const field = e.currentTarget.dataset.field;
    const key = `promo.${type}.${field}`;
    this.setData({ [key]: parseFloat(e.detail.value) || 0 });
  },

  // 选择图片
  chooseImage: function (e) {
    const type = e.currentTarget.dataset.type;
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath;
        this.uploadImage(tempPath, type);
      }
    });
  },

  // 上传图片
  uploadImage: async function (tempPath, type) {
    util.showLoading('上传中...');

    try {
      const cloudPath = `shop/${type}_${Date.now()}.jpg`;
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath: tempPath
      });

      // 获取临时链接
      const urlRes = await wx.cloud.getTempFileURL({ fileList: [uploadRes.fileID] });
      const tempUrl = urlRes.fileList[0]?.tempFileURL || tempPath;

      this.setData({ [type]: tempUrl });

      // 保存到数据库
      await db.collection('shops').doc(this.data.shopId).update({
        data: { [type]: uploadRes.fileID }
      });

      util.hideLoading();
      util.showSuccess('上传成功');
    } catch (err) {
      util.hideLoading();
      util.showError('上传失败');
    }
  },

  // 保存设置
  saveSettings: async function () {
    if (!this.data.shopName) {
      util.showError('请输入店铺名称');
      return;
    }

    util.showLoading('保存中...');

    try {
      await db.collection('shops').doc(this.data.shopId).update({
        data: {
          name: this.data.shopName,
          phone: this.data.phone,
          address: this.data.address,
          announcement: this.data.announcement,
          enablePay: this.data.enablePay,
          newOrderSound: this.data.newOrderSound,
          autoRefresh: this.data.autoRefresh,
          notifyTemplateId: this.data.notifyTemplateId,
          userNotifyTemplateId: this.data.userNotifyTemplateId,
          dayChangeTime: this.data.dayChangeTime,
          promo: this.data.promo
        }
      });

      util.hideLoading();
      util.showSuccess('保存成功');
    } catch (err) {
      util.hideLoading();
      util.showError('保存失败');
    }
  },

  // 显示修改密码弹窗
  showChangePassword: function () {
    this.setData({
      showPasswordModal: true,
      oldPassword: '',
      newPassword: '',
      confirmPassword: ''
    });
  },

  // 关闭密码弹窗
  closePasswordModal: function () {
    this.setData({ showPasswordModal: false });
  },

  // 密码输入
  onOldPasswordInput: function (e) {
    this.setData({ oldPassword: e.detail.value });
  },

  onNewPasswordInput: function (e) {
    this.setData({ newPassword: e.detail.value });
  },

  onConfirmPasswordInput: function (e) {
    this.setData({ confirmPassword: e.detail.value });
  },

  // 修改密码（通过云函数）
  changePassword: async function () {
    const { oldPassword, newPassword, confirmPassword } = this.data;

    if (!oldPassword) {
      util.showError('请输入原密码');
      return;
    }
    if (!newPassword) {
      util.showError('请输入新密码');
      return;
    }
    if (newPassword.length < 4) {
      util.showError('新密码至少4位');
      return;
    }
    if (newPassword !== confirmPassword) {
      util.showError('两次密码不一致');
      return;
    }

    util.showLoading('修改中...');

    try {
      const res = await wx.cloud.callFunction({
        name: 'auth',
        data: {
          action: 'changePassword',
          oldPassword,
          newPassword
        }
      });

      util.hideLoading();

      if (res.result && res.result.success) {
        util.showSuccess('密码修改成功');
        this.closePasswordModal();
      } else {
        util.showError(res.result?.message || '修改失败');
      }
    } catch (err) {
      util.hideLoading();
      util.showError('修改失败');
    }
  },

  // 注销店铺
  deleteShop: async function () {
    try {
      await util.confirm('确定要注销店铺吗？此操作不可恢复！', '危险操作');

      // 二次确认
      await util.confirm('所有数据将被删除，确定继续？', '最后确认');

      util.showLoading('注销中...');

      // 删除所有数据
      await Promise.all([
        db.collection('shops').doc(this.data.shopId).remove(),
        // 商品和订单需要通过云函数删除（权限问题）
      ]);

      util.hideLoading();
      app.globalData.isOwner = false;
      util.showSuccess('已注销');

      setTimeout(() => {
        wx.reLaunch({ url: '/pages/menu/index' });
      }, 1000);
    } catch (err) {
      // 用户取消或出错
      util.hideLoading();
    }
  },

  // 导航（改用 navigateTo）
  goOrders: function () {
    wx.navigateTo({ url: '/pages/admin/index' });
  },

  goProducts: function () {
    wx.navigateTo({ url: '/pages/products/index' });
  },

  goStats: function () {
    wx.navigateTo({ url: '/pages/stats/index' });
  }
});
