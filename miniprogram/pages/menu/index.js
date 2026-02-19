// 顾客点餐页
const app = getApp();
const db = wx.cloud.database();
const util = require('../../utils/util.js');
const config = require('../../utils/config.js');

Page({
  data: {
    shopName: '扫码点餐',
    shopInfo: {},
    isOpen: true,
    showShopInfo: false,
    products: [],
    frequentProducts: [],
    favorites: [],
    cart: {},
    cartTotal: 0,
    cartCount: 0,
    showCart: false,
    showDetail: false,
    currentProduct: null,
    specsWithQty: [],         // 带数量的规格列表
    specTotalPrice: 0,        // 规格小计价格
    promo: null,
    discount: 0,
    discountText: '',
    isNewUser: false,
    loading: true,
    lastLoadTime: 0          // 上次加载时间，避免重复加载
  },

  onLoad: function () {
    this.initData();
  },

  onShow: function () {
    // 避免短时间内重复加载（3秒内）
    const now = Date.now();
    if (now - this.data.lastLoadTime > 3000) {
      this.loadProducts();
      this.loadShopInfo();
    }

    // 检查是否有再来一单的购物车
    if (app.globalData.reorderCart) {
      this.setData({ cart: app.globalData.reorderCart });
      this.updateCart(app.globalData.reorderCart);
      app.globalData.reorderCart = null;
      util.showSuccess('已加入购物车');
    } else {
      // 从 storage 恢复购物车
      const cart = wx.getStorageSync('cart') || {};
      const cartTotal = wx.getStorageSync('cartTotal') || 0;
      this.setData({ cart, cartTotal });
      this.updateCartCount(cart);
    }
  },

  // 初始化数据
  initData: function () {
    this.loadProducts();
    this.loadShopInfo();
    this.loadFavorites();
    this.checkNewUser();
  },

  // 加载店铺信息
  loadShopInfo: async function () {
    try {
      const res = await db.collection('shops').limit(1).get();
      if (res.data.length > 0) {
        let shop = res.data[0];
        // 转换云存储图片
        shop = await util.convertCloudFiles(shop, ['logo', 'license', 'foodLicense']);

        this.setData({
          shopName: shop.name || '扫码点餐',
          shopInfo: shop,
          isOpen: shop.isOpen !== false,
          promo: shop.promo || null,
          lastLoadTime: Date.now()
        });
      }
    } catch (err) {
      console.error('加载店铺信息失败', err);
    }
  },

  // 加载商品列表
  loadProducts: async function () {
    this.setData({ loading: true });
    try {
      const res = await db.collection('products')
        .where({ status: 1 })
        .orderBy('sort', 'asc')
        .get();

      let products = res.data;
      // 转换图片
      products = await util.convertProductImages(products);
      // 标记收藏
      products = this.markFavorites(products);

      this.setData({
        products,
        loading: false,
        lastLoadTime: Date.now()
      });

      // 加载常点商品
      this.loadFrequentProducts(products);
    } catch (err) {
      console.error('加载商品失败', err);
      this.setData({ loading: false });
    }
  },

  // 加载常点商品
  loadFrequentProducts: function (allProducts) {
    const frequentIds = wx.getStorageSync('frequentProducts') || [];
    if (frequentIds.length === 0) return;

    const frequentProducts = frequentIds
      .map(id => allProducts.find(p => p._id === id))
      .filter(p => p && p.status === 1)
      .slice(0, 6);

    this.setData({ frequentProducts });
  },

  // 加载收藏列表
  loadFavorites: function () {
    const favorites = wx.getStorageSync('favorites') || [];
    this.setData({ favorites });
  },

  // 标记收藏商品
  markFavorites: function (products) {
    const favorites = this.data.favorites;
    return products.map(p => ({
      ...p,
      isFav: favorites.includes(p._id)
    }));
  },

  // 检查是否新用户
  checkNewUser: async function () {
    await app.waitForOpenid();
    if (!app.globalData.openid) return;

    try {
      const res = await db.collection('orders')
        .where({ customerOpenid: app.globalData.openid })
        .count();
      this.setData({ isNewUser: res.total === 0 });
    } catch (err) {
      console.error('检查新用户失败', err);
    }
  },

  // 切换收藏
  toggleFav: function (e) {
    const id = e.currentTarget.dataset.id;
    let favorites = [...this.data.favorites];
    const index = favorites.indexOf(id);

    if (index > -1) {
      favorites.splice(index, 1);
    } else {
      favorites.push(id);
    }

    wx.setStorageSync('favorites', favorites);
    this.setData({ favorites });

    // 更新商品列表中的收藏状态
    const products = this.data.products.map(p => ({
      ...p,
      isFav: favorites.includes(p._id)
    }));
    this.setData({ products });

    util.showSuccess(index > -1 ? '已取消收藏' : '已收藏');
  },

  // 显示商品详情（规格选择）
  showProductDetail: function (e) {
    const product = e.currentTarget.dataset.product;
    if (product.stock === 0) {
      util.showError('商品已售罄');
      return;
    }

    // 如果有规格，显示规格选择弹窗
    if (product.specs && product.specs.length > 0) {
      // 为每个规格初始化数量为0
      const specsWithQty = product.specs.map(spec => ({
        ...spec,
        quantity: 0
      }));

      this.setData({
        showDetail: true,
        currentProduct: product,
        specsWithQty,
        specTotalPrice: product.price  // 初始小计 = 商品基础价格
      });
    } else {
      // 无规格直接加入购物车
      this.addToCart(product, [], 1);
    }
  },

  // 规格数量增减
  changeSpecQty: function (e) {
    const index = e.currentTarget.dataset.index;
    const type = e.currentTarget.dataset.type;
    const specsWithQty = [...this.data.specsWithQty];

    if (type === 'minus' && specsWithQty[index].quantity > 0) {
      specsWithQty[index].quantity--;
    } else if (type === 'plus') {
      specsWithQty[index].quantity++;
    }

    // 计算小计价格：商品基础价格 + 各规格(价格 × 数量)之和
    const specPriceSum = specsWithQty.reduce((sum, s) => sum + s.price * s.quantity, 0);
    const specTotalPrice = this.data.currentProduct.price + specPriceSum;

    this.setData({ specsWithQty, specTotalPrice });
  },

  // 确认添加规格商品
  confirmAddSpec: function () {
    const { currentProduct, specsWithQty, specTotalPrice } = this.data;

    // 筛选出数量大于0的规格
    const selectedSpecs = specsWithQty.filter(s => s.quantity > 0);

    this.addToCart(currentProduct, selectedSpecs, specTotalPrice);
    this.closeDetail();
  },

  // 关闭详情弹窗
  closeDetail: function () {
    this.setData({
      showDetail: false,
      currentProduct: null,
      specsWithQty: [],
      specTotalPrice: 0
    });
  },

  // 快速添加（无规格商品或常点商品）
  quickAdd: function (e) {
    const product = e.currentTarget.dataset.product;
    if (!this.data.isOpen) {
      util.showError('店铺已打烊');
      return;
    }
    if (product.stock === 0) {
      util.showError('商品已售罄');
      return;
    }

    // 有规格的商品显示选择弹窗
    if (product.specs && product.specs.length > 0) {
      this.showProductDetail(e);
      return;
    }

    this.addToCart(product, null, 1);
  },

  // 添加到购物车
  addToCart: function (product, specs, totalPrice) {
    const cart = { ...this.data.cart };

    // 生成规格描述：规格名×数量
    const specDesc = (specs || []).map(s => s.quantity > 1 ? `${s.name}×${s.quantity}` : s.name);
    const specNames = specDesc.sort();
    const key = product._id + (specNames.length > 0 ? '_' + specNames.join('_') : '');

    // 如果传入的是计算好的总价，直接使用；否则计算
    let finalPrice = totalPrice;
    if (typeof totalPrice !== 'number') {
      const specPriceSum = (specs || []).reduce((sum, s) => sum + s.price * s.quantity, 0);
      finalPrice = product.price + specPriceSum;
    }

    if (cart[key]) {
      // 相同商品+规格组合，数量+1
      cart[key].quantity += 1;
    } else {
      cart[key] = {
        productId: product._id,
        name: product.name,
        price: finalPrice,
        image: product.image,
        quantity: 1,
        specName: specDesc.join('+')  // 规格描述用+连接
      };
    }

    this.updateCart(cart);
    this.updateFrequent(product._id);
    util.showSuccess('已加入购物车');
  },

  // 更新常点商品
  updateFrequent: function (productId) {
    let frequentIds = wx.getStorageSync('frequentProducts') || [];
    // 移到最前面
    frequentIds = frequentIds.filter(id => id !== productId);
    frequentIds.unshift(productId);
    // 最多保存10个
    frequentIds = frequentIds.slice(0, 10);
    wx.setStorageSync('frequentProducts', frequentIds);
  },

  // 更新购物车
  updateCart: function (cart) {
    let total = 0;
    let count = 0;

    Object.values(cart).forEach(item => {
      total += item.price * item.quantity;
      count += item.quantity;
    });

    // 计算优惠
    const { discount, discountText } = this.calculateDiscount(total);

    this.setData({
      cart,
      cartTotal: Math.round(total * 100) / 100,
      cartCount: count,
      discount,
      discountText
    });

    // 保存到storage
    wx.setStorageSync('cart', cart);
    wx.setStorageSync('cartTotal', total);
  },

  // 更新购物车数量（不重新计算总价）
  updateCartCount: function (cart) {
    let count = 0;
    Object.values(cart).forEach(item => {
      count += item.quantity;
    });
    this.setData({ cartCount: count });
  },

  // 计算优惠
  calculateDiscount: function (total) {
    const { promo, isNewUser } = this.data;
    if (!promo) return { discount: 0, discountText: '' };

    let discount = 0;
    let texts = [];

    // 满减
    if (promo.fullReduce && promo.fullReduce.enabled) {
      if (total >= promo.fullReduce.threshold) {
        discount += promo.fullReduce.discount;
        texts.push(`满${promo.fullReduce.threshold}减${promo.fullReduce.discount}`);
      }
    }

    // 新用户优惠
    if (promo.newUser && promo.newUser.enabled && isNewUser) {
      discount += promo.newUser.discount;
      texts.push(`新客立减${promo.newUser.discount}元`);
    }

    return {
      discount: Math.min(discount, total),  // 优惠不能超过总价
      discountText: texts.join('，')
    };
  },

  // 显示/隐藏购物车
  toggleCart: function () {
    if (this.data.cartCount === 0) {
      util.showError('购物车是空的');
      return;
    }

    // 生成购物车列表（带key）
    const cartList = Object.entries(this.data.cart).map(([key, item]) => ({
      ...item,
      key
    }));

    this.setData({
      showCart: !this.data.showCart,
      cartList
    });
  },

  // 关闭购物车
  closeCart: function () {
    this.setData({ showCart: false });
  },

  // 购物车商品数量增减
  changeQty: function (e) {
    const key = e.currentTarget.dataset.key;
    const type = e.currentTarget.dataset.type;
    const cart = { ...this.data.cart };

    if (!cart[key]) return;

    if (type === 'minus') {
      cart[key].quantity--;
      if (cart[key].quantity <= 0) {
        delete cart[key];
      }
    } else {
      // 检查库存
      const product = this.data.products.find(p => p._id === cart[key].productId);
      if (product && product.stock !== -1 && cart[key].quantity >= product.stock) {
        util.showError(`库存仅剩${product.stock}份`);
        return;
      }
      cart[key].quantity++;
    }

    this.updateCart(cart);

    // 更新购物车列表
    const cartList = Object.entries(cart).map(([k, item]) => ({
      ...item,
      key: k
    }));
    this.setData({ cartList });

    // 如果购物车空了，关闭弹窗
    if (Object.keys(cart).length === 0) {
      this.setData({ showCart: false });
    }
  },

  // 清空购物车（带确认）
  clearCart: function () {
    util.confirm('确定要清空购物车吗？').then(() => {
      this.setData({
        cart: {},
        cartTotal: 0,
        cartCount: 0,
        showCart: false,
        discount: 0,
        discountText: ''
      });
      wx.removeStorageSync('cart');
      wx.removeStorageSync('cartTotal');
    }).catch(() => {});
  },

  // 去结算
  goCheckout: function () {
    if (!this.data.isOpen) {
      util.showError('店铺已打烊');
      return;
    }
    if (this.data.cartCount === 0) {
      util.showError('请先选择商品');
      return;
    }

    // 保存购物车数据
    wx.setStorageSync('cart', this.data.cart);
    wx.setStorageSync('cartTotal', this.data.cartTotal);
    wx.setStorageSync('discount', this.data.discount);
    wx.setStorageSync('discountText', this.data.discountText);
    wx.navigateTo({ url: '/pages/order/index' });
  },

  // 显示店铺信息弹窗
  showShopInfoPopup: function () {
    this.setData({ showShopInfo: true });
  },

  // 关闭店铺信息弹窗
  closeShopInfo: function () {
    this.setData({ showShopInfo: false });
  },

  // 拨打电话
  callPhone: function () {
    if (this.data.shopInfo.phone) {
      wx.makePhoneCall({ phoneNumber: this.data.shopInfo.phone });
    }
  },

  // 预览证照
  previewLicense: function (e) {
    const url = e.currentTarget.dataset.url;
    if (url) {
      wx.previewImage({ urls: [url], current: url });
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
