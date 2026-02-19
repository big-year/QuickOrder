// 商品管理页
const db = wx.cloud.database();
const util = require('../../utils/util.js');
const config = require('../../utils/config.js');

Page({
  data: {
    products: [],
    showModal: false,
    editingProduct: {},
    specNameInput: '',
    specPriceInput: '',
    loading: true
  },

  onLoad: function () {
    this.loadProducts();
  },

  onShow: function () {
    // 避免重复加载
    if (this.data.products.length > 0) {
      this.refreshProducts();
    }
  },

  // 加载商品（含销量统计）
  loadProducts: async function () {
    this.setData({ loading: true });

    try {
      const res = await db.collection('products').orderBy('sort', 'asc').get();
      let products = res.data;

      // 通过云函数获取销量
      const salesRes = await wx.cloud.callFunction({
        name: 'order',
        data: { action: 'getSales' }
      });

      if (salesRes.result && salesRes.result.success) {
        const salesMap = salesRes.result.salesMap;
        products.forEach(p => {
          p.sales = salesMap[p._id] || 0;
        });
      }

      // 转换图片
      products = await util.convertProductImages(products);

      this.setData({ products, loading: false });
    } catch (err) {
      console.error('加载商品失败', err);
      this.setData({ loading: false });
      util.showError('加载失败');
    }
  },

  // 刷新商品（静默）
  refreshProducts: async function () {
    try {
      const res = await db.collection('products').orderBy('sort', 'asc').get();
      let products = res.data;
      products = await util.convertProductImages(products);
      this.setData({ products });
    } catch (err) {
      console.error('刷新商品失败', err);
    }
  },

  // 切换上下架
  toggleStatus: async function (e) {
    const id = e.currentTarget.dataset.id;
    const currentStatus = e.currentTarget.dataset.status;
    const newStatus = currentStatus === 1 ? 0 : 1;

    try {
      await db.collection('products').doc(id).update({
        data: { status: newStatus }
      });
      util.showSuccess(newStatus === 1 ? '已上架' : '已下架');
      this.refreshProducts();
    } catch (err) {
      util.showError('操作失败');
    }
  },

  // 添加商品
  addProduct: function () {
    this.setData({
      showModal: true,
      editingProduct: {
        name: '',
        price: '',
        image: '',
        status: 1,
        specs: [],
        stock: -1,
        sort: 0
      },
      specNameInput: '',
      specPriceInput: ''
    });
  },

  // 编辑商品
  editProduct: function (e) {
    const product = e.currentTarget.dataset.product;
    this.setData({
      showModal: true,
      editingProduct: { ...product },
      specNameInput: '',
      specPriceInput: ''
    });
  },

  // 关闭弹窗
  closeModal: function () {
    this.setData({ showModal: false });
  },

  // 输入处理
  onNameInput: function (e) {
    this.setData({ 'editingProduct.name': e.detail.value });
  },

  onPriceInput: function (e) {
    this.setData({ 'editingProduct.price': parseFloat(e.detail.value) || 0 });
  },

  onStockInput: function (e) {
    const val = e.detail.value;
    this.setData({ 'editingProduct.stock': val === '' ? -1 : parseInt(val) });
  },

  onSortInput: function (e) {
    this.setData({ 'editingProduct.sort': parseInt(e.detail.value) || 0 });
  },

  onSpecNameInput: function (e) {
    this.setData({ specNameInput: e.detail.value });
  },

  onSpecPriceInput: function (e) {
    this.setData({ specPriceInput: e.detail.value });
  },

  // 添加规格
  addSpec: function () {
    const name = this.data.specNameInput.trim();
    const price = parseFloat(this.data.specPriceInput) || 0;

    if (!name) {
      util.showError('请输入规格名称');
      return;
    }

    const specs = [...(this.data.editingProduct.specs || [])];

    // 检查重复
    if (specs.some(s => s.name === name)) {
      util.showError('规格已存在');
      return;
    }

    specs.push({ name, price });
    this.setData({
      'editingProduct.specs': specs,
      specNameInput: '',
      specPriceInput: ''
    });
  },

  // 删除规格
  removeSpec: function (e) {
    const index = e.currentTarget.dataset.index;
    const specs = [...this.data.editingProduct.specs];
    specs.splice(index, 1);
    this.setData({ 'editingProduct.specs': specs });
  },

  // 选择图片
  chooseImage: function () {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath;
        this.uploadImage(tempPath);
      }
    });
  },

  // 上传图片
  uploadImage: async function (tempPath) {
    util.showLoading('上传中...');

    try {
      const cloudPath = `products/${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath: tempPath
      });

      // 获取临时链接用于预览
      const urlRes = await wx.cloud.getTempFileURL({ fileList: [uploadRes.fileID] });
      const tempUrl = urlRes.fileList[0]?.tempFileURL || tempPath;

      this.setData({
        'editingProduct.image': uploadRes.fileID,
        'editingProduct.imageUrl': tempUrl
      });

      util.hideLoading();
      util.showSuccess('上传成功');
    } catch (err) {
      util.hideLoading();
      util.showError('上传失败');
    }
  },

  // 保存商品
  saveProduct: async function () {
    const product = this.data.editingProduct;

    if (!product.name) {
      util.showError('请输入商品名称');
      return;
    }
    if (!product.price && product.price !== 0) {
      util.showError('请输入商品价格');
      return;
    }

    util.showLoading('保存中...');

    const data = {
      name: product.name,
      price: product.price,
      image: product.image || '',
      status: product.status,
      specs: product.specs || [],
      stock: product.stock,
      sort: product.sort || 0
    };

    try {
      if (product._id) {
        await db.collection('products').doc(product._id).update({ data });
      } else {
        data.createTime = db.serverDate();
        data.sales = 0;
        await db.collection('products').add({ data });
      }

      util.hideLoading();
      util.showSuccess('保存成功');
      this.closeModal();
      this.loadProducts();
    } catch (err) {
      util.hideLoading();
      util.showError('保存失败');
    }
  },

  // 删除商品
  deleteProduct: async function (e) {
    const id = e.currentTarget.dataset.id;

    try {
      await util.confirm('确定删除该商品？');

      util.showLoading('删除中...');
      await db.collection('products').doc(id).remove();
      util.hideLoading();
      util.showSuccess('已删除');
      this.loadProducts();
    } catch (err) {
      if (err !== false) {
        util.hideLoading();
        util.showError('删除失败');
      }
    }
  },

  // 售罄
  soldOut: async function (e) {
    const id = e.currentTarget.dataset.id;

    try {
      await db.collection('products').doc(id).update({
        data: { status: 0, stock: 0 }
      });
      util.showSuccess('已售罄');
      this.refreshProducts();
    } catch (err) {
      util.showError('操作失败');
    }
  },

  // 补货
  restock: async function (e) {
    const id = e.currentTarget.dataset.id;
    const product = this.data.products.find(p => p._id === id);
    const currentStock = product.stock >= 0 ? product.stock : 0;

    try {
      await db.collection('products').doc(id).update({
        data: {
          stock: currentStock + 10,
          status: 1
        }
      });
      util.showSuccess('+10 补货成功');
      this.refreshProducts();
    } catch (err) {
      util.showError('操作失败');
    }
  },

  // 导航（改用 navigateTo）
  goOrders: function () {
    wx.navigateTo({ url: '/pages/admin/index' });
  },

  goStats: function () {
    wx.navigateTo({ url: '/pages/stats/index' });
  },

  goSettings: function () {
    wx.navigateTo({ url: '/pages/settings/index' });
  }
});
