import React, { useState, useEffect } from 'react';
import { api } from '../context/AuthContext';
import { ShoppingBag, Search, Filter, ShoppingCart, X, Star, Plus, Minus, Trash, ArrowRight, User, Package, ChevronRight, Truck, CheckCircle2 } from 'lucide-react';

const ShopTab = () => {
  const [products, setProducts] = useState([]);
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('newest');
  const [loading, setLoading] = useState(true);

  // Cart & Order states
  const [cart, setCart] = useState({ items: [] });
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [checkingOut, setCheckingOut] = useState(false);

  // Product Details Modal state
  const [activeProduct, setActiveProduct] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [postingReview, setPostingReview] = useState(false);

  // Orders state
  const [orders, setOrders] = useState([]);
  const [isOrdersOpen, setIsOrdersOpen] = useState(false);

  const fetchProducts = async () => {
    setLoading(true);
    try {
      const response = await api.get(
        `/api/shop/products?category=${category}&search=${search}&sort=${sort}`
      );
      setProducts(response.data);
    } catch (err) {
      console.error('Error fetching products:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchCart = async () => {
    try {
      const response = await api.get('/api/shop/cart');
      setCart(response.data);
    } catch (err) {
      console.error('Error fetching cart:', err);
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await api.get('/api/shop/orders');
      setOrders(response.data);
    } catch (err) {
      console.error('Error fetching orders:', err);
    }
  };

  useEffect(() => {
    fetchProducts();
  }, [category, sort]);

  useEffect(() => {
    fetchCart();
    fetchOrders();
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchProducts();
  };

  const handleAddToCart = async (productId, quantity = 1) => {
    try {
      const response = await api.post('/api/shop/cart', { productId, quantity });
      setCart(response.data);
      alert('Product added to cart!');
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Error adding to cart');
    }
  };

  const handleUpdateCartQty = async (productId, quantity) => {
    if (quantity <= 0) {
      handleRemoveFromCart(productId);
      return;
    }
    try {
      const response = await api.post('/api/shop/cart', { productId, quantity });
      setCart(response.data);
    } catch (err) {
      console.error(err);
      alert(err.response?.data?.message || 'Error updating cart quantity');
    }
  };

  const handleRemoveFromCart = async (productId) => {
    try {
      const response = await api.delete(`/api/shop/cart/${productId}`);
      setCart(response.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!checkoutAddress.trim()) return;

    setCheckingOut(true);
    setCheckoutError('');

    try {
      const response = await api.post('/api/shop/checkout', { address: checkoutAddress });
      alert(response.data.message);
      
      // Reset & refresh
      setCart({ items: [] });
      setCheckoutAddress('');
      setIsCartOpen(false);
      fetchOrders();
      fetchProducts(); // Refresh stock counts in products list
    } catch (err) {
      console.error(err);
      setCheckoutError(err.response?.data?.message || 'Error checking out');
    } finally {
      setCheckingOut(false);
    }
  };

  const handlePostReview = async (e) => {
    e.preventDefault();
    if (!reviewText.trim()) return;

    setPostingReview(true);
    try {
      const response = await api.post(`/api/shop/products/${activeProduct._id}/review`, {
        rating: reviewRating,
        text: reviewText,
      });
      setActiveProduct(response.data); // Update modal product detail
      setReviewText('');
      setReviewRating(5);
      fetchProducts(); // Update rating in main list
    } catch (err) {
      console.error(err);
      alert('Error posting review');
    } finally {
      setPostingReview(false);
    }
  };

  // Admin Simulator helper to change shipping stages (Placed -> Packed -> Shipped -> Delivered)
  const handleSimulateOrderStatus = async (orderId, currentStatus) => {
    const nextStatuses = {
      Placed: 'Packed',
      Packed: 'Shipped',
      Shipped: 'Delivered',
    };
    const next = nextStatuses[currentStatus];
    if (!next) return;

    try {
      await api.put(`/api/shop/orders/${orderId}/status`, { status: next });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const cartTotal = cart.items.reduce(
    (acc, item) => acc + (item.product?.price || 0) * item.quantity,
    0
  );
  
  const cartItemCount = cart.items.reduce((acc, item) => acc + item.quantity, 0);

  return (
    <div className="flex flex-col h-full bg-slate-50 dark:bg-slate-950 p-4 space-y-4 overflow-y-auto">
      {/* Top Navbar */}
      <div className="flex items-center justify-between bg-white dark:bg-slate-900 px-4 py-3 rounded-2xl border border-slate-100 dark:border-slate-800 shrink-0">
        <h2 className="text-xl font-bold flex items-center gap-1.5">
          <ShoppingBag className="h-5.5 w-5.5 text-emerald-500" />
          Store
        </h2>

        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsOrdersOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-100 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800 text-xs font-semibold"
          >
            <Package className="h-4 w-4" />
            My Orders
          </button>
          
          <button
            onClick={() => setIsCartOpen(true)}
            className="relative p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-600 dark:bg-emerald-950/20 dark:hover:bg-emerald-950/30 transition-colors"
          >
            <ShoppingCart className="h-5 w-5" />
            {cartItemCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 bg-red-500 text-white text-[9px] font-bold h-4.5 w-4.5 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-955">
                {cartItemCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Catalog Search & Category Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 shrink-0">
        <form onSubmit={handleSearchSubmit} className="relative md:col-span-2">
          <input
            type="text"
            placeholder="Search products..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="block w-full rounded-xl border border-slate-100 bg-white py-2.5 pl-3 pr-10 text-sm focus:outline-none dark:border-slate-850 dark:bg-slate-900"
          />
          <button type="submit" className="absolute right-3 top-3 text-slate-400">
            <Search className="h-4.5 w-4.5" />
          </button>
        </form>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="rounded-xl border border-slate-100 bg-white py-2.5 px-3 text-sm focus:outline-none dark:border-slate-850 dark:bg-slate-900"
        >
          <option value="newest">Newest Arrivals</option>
          <option value="price_asc">Price: Low to High</option>
          <option value="price_desc">Price: High to Low</option>
          <option value="rating">Top Rated</option>
        </select>
      </div>

      {/* Categories Row */}
      <div className="flex gap-2 overflow-x-auto select-none shrink-0 py-1">
        {['', 'Premium Features', 'Accessories', 'Electronics', 'Lifestyle'].map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
              category === cat
                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
                : 'bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {cat || 'All Items'}
          </button>
        ))}
      </div>

      {/* Products Grid */}
      <div className="flex-1 min-h-0">
        {loading ? (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white dark:bg-slate-900 rounded-2xl p-3 space-y-3">
                <div className="h-32 bg-slate-100 dark:bg-slate-850 rounded-xl"></div>
                <div className="h-3.5 w-2/3 bg-slate-100 dark:bg-slate-850 rounded"></div>
                <div className="h-3.5 w-1/3 bg-slate-100 dark:bg-slate-850 rounded"></div>
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-slate-400 bg-white dark:bg-slate-900 rounded-2xl">
            <ShoppingBag className="h-12 w-12 stroke-1 text-slate-300 mb-2" />
            <p className="text-sm">No products found</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {products.map((product) => (
              <div
                key={product._id}
                className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl p-3 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between"
              >
                <div className="cursor-pointer" onClick={() => setActiveProduct(product)}>
                  <div className="h-32 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-850 relative">
                    <img src={product.images[0]} alt={product.name} className="h-full w-full object-cover" />
                    {product.stock === 0 && (
                      <span className="absolute inset-0 bg-black/60 text-white font-bold flex items-center justify-center text-xs">
                        SOLD OUT
                      </span>
                    )}
                  </div>
                  <h4 className="font-semibold text-xs mt-2 text-slate-900 dark:text-white truncate">
                    {product.name}
                  </h4>
                  <div className="flex items-center gap-1 mt-1 text-[10px] text-amber-500 font-bold">
                    <Star className="h-3 w-3 fill-amber-500" />
                    <span>{product.rating.toFixed(1)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between mt-3 pt-2 border-t border-slate-50 dark:border-slate-800">
                  <span className="font-bold text-xs">₹{product.price}</span>
                  <button
                    onClick={() => handleAddToCart(product._id)}
                    disabled={product.stock === 0}
                    className="px-2.5 py-1 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 dark:disabled:bg-slate-800 text-white rounded-lg text-[10px] font-semibold transition-colors"
                  >
                    Add
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PRODUCT DETAILS MODAL */}
      {activeProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xl border border-slate-100 dark:border-slate-800 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                {activeProduct.category}
              </span>
              <button
                onClick={() => {
                  setActiveProduct(null);
                  setReviewText('');
                }}
                className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Product description */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
              <div className="h-44 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-850">
                <img src={activeProduct.images[0]} alt={activeProduct.name} className="h-full w-full object-cover" />
              </div>
              <div className="space-y-2">
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">{activeProduct.name}</h3>
                <h4 className="text-xl font-extrabold text-emerald-500">₹{activeProduct.price}</h4>
                <div className="flex items-center gap-1 text-xs text-amber-500 font-bold">
                  <Star className="h-4.5 w-4.5 fill-amber-500" />
                  <span>{activeProduct.rating.toFixed(1)} / 5</span>
                </div>
                <p className={`text-xs font-semibold ${activeProduct.stock > 0 ? 'text-emerald-500' : 'text-red-500'}`}>
                  {activeProduct.stock > 0 ? `In Stock: ${activeProduct.stock} left` : 'Out of Stock'}
                </p>
                
                <button
                  onClick={() => handleAddToCart(activeProduct._id)}
                  disabled={activeProduct.stock === 0}
                  className="w-full py-2 bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-200 text-white rounded-xl text-xs font-semibold shadow-md"
                >
                  Add to Shopping Cart
                </button>
              </div>
            </div>

            <p className="text-xs text-slate-650 dark:text-slate-350 mt-4 leading-relaxed bg-slate-50 dark:bg-slate-850/30 p-3 rounded-xl">
              {activeProduct.description}
            </p>

            {/* Reviews Section */}
            <div className="mt-6 pt-4 border-t border-slate-150 dark:border-slate-800 space-y-4">
              <h4 className="font-bold text-sm">Customer Reviews ({activeProduct.reviews.length})</h4>

              {activeProduct.reviews.length === 0 ? (
                <p className="text-xs text-slate-400 italic">No reviews yet for this product. Be the first to review!</p>
              ) : (
                <div className="space-y-3 max-h-40 overflow-y-auto">
                  {activeProduct.reviews.map((rev, idx) => (
                    <div key={idx} className="bg-slate-50 dark:bg-slate-850/40 p-2.5 rounded-xl text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{rev.name}</span>
                        <div className="flex items-center text-amber-500">
                          <Star className="h-3 w-3 fill-amber-500" />
                          <span className="text-[10px] ml-0.5">{rev.rating}</span>
                        </div>
                      </div>
                      <p className="text-slate-600 dark:text-slate-300">{rev.text}</p>
                    </div>
                  ))}
                </div>
              )}

              {/* Add review form */}
              <form onSubmit={handlePostReview} className="space-y-3 pt-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500">Your Rating:</span>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="text-amber-500 hover:scale-110 transition-transform"
                      >
                        <Star className={`h-4.5 w-4.5 ${reviewRating >= star ? 'fill-amber-500' : ''}`} />
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    required
                    placeholder="Write a product review..."
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 py-2 px-3 text-xs focus:outline-none dark:border-slate-800 dark:bg-slate-800"
                  />
                  <button
                    type="submit"
                    disabled={postingReview || !reviewText.trim()}
                    className="px-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold"
                  >
                    Submit
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* SHOPPING CART SIDEBAR SLIDE OVER */}
      {isCartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full p-6 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-lg font-bold flex items-center gap-1.5">
                  <ShoppingCart className="h-5 w-5 text-emerald-500" />
                  Your Cart
                </h3>
                <button
                  onClick={() => {
                    setIsCartOpen(false);
                    setCheckoutError('');
                  }}
                  className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {checkoutError && (
                <div className="mt-4 p-3 rounded-lg bg-red-50 text-red-700 text-xs font-semibold dark:bg-red-955/20 dark:text-red-400">
                  {checkoutError}
                </div>
              )}

              {/* Cart Items List */}
              <div className="mt-4 overflow-y-auto max-h-[50vh] space-y-4">
                {cart.items.length === 0 ? (
                  <p className="text-center text-sm text-slate-400 py-12">Your shopping cart is empty</p>
                ) : (
                  cart.items.map((item) => {
                    if (!item.product) return null;
                    return (
                      <div
                        key={item.product._id}
                        className="flex items-center justify-between p-3 border border-slate-50 dark:border-slate-800/80 rounded-xl"
                      >
                        <div className="flex items-center gap-3">
                          <div className="h-12 w-12 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                            <img src={item.product.images[0]} alt="Pic" className="h-full w-full object-cover" />
                          </div>
                          <div>
                            <h4 className="font-semibold text-xs truncate max-w-[150px]">{item.product.name}</h4>
                            <p className="text-xs font-bold text-emerald-500 mt-1">₹{item.product.price}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Quantity selectors */}
                          <div className="flex items-center border border-slate-100 dark:border-slate-800 rounded-lg">
                            <button
                              onClick={() => handleUpdateCartQty(item.product._id, item.quantity - 1)}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-450"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2 text-xs font-bold">{item.quantity}</span>
                            <button
                              onClick={() => handleUpdateCartQty(item.product._id, item.quantity + 1)}
                              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-450"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>

                          <button
                            onClick={() => handleRemoveFromCart(item.product._id)}
                            className="p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-lg"
                          >
                            <Trash className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Cart checkout footer */}
            {cart.items.length > 0 && (
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-4">
                <div className="flex justify-between items-baseline">
                  <span className="text-xs text-slate-500">Subtotal:</span>
                  <span className="text-xl font-bold">₹{cartTotal.toLocaleString('en-IN')}</span>
                </div>

                <form onSubmit={handleCheckout} className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Delivery Address
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 123 Main St, Sector 4, Bangalore"
                      value={checkoutAddress}
                      onChange={(e) => setCheckoutAddress(e.target.value)}
                      className="block w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 px-3 text-xs focus:outline-none dark:border-slate-800 dark:bg-slate-800 text-slate-900 dark:text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={checkingOut || !checkoutAddress.trim()}
                    className="w-full flex justify-center items-center gap-1.5 py-3 bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-white rounded-xl text-sm font-semibold shadow-md shadow-emerald-500/10"
                  >
                    {checkingOut ? 'Checking out...' : 'Pay via Wallet Sandbox'}
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MY ORDERS MODAL */}
      {isOrdersOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-xl border border-slate-100 dark:border-slate-800 max-h-[80vh] flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <h3 className="text-lg font-bold flex items-center gap-1.5">
                  <Package className="h-5.5 w-5.5 text-emerald-500" />
                  My Orders
                </h3>
                <button
                  onClick={() => setIsOrdersOpen(false)}
                  className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Orders List */}
              <div className="mt-4 overflow-y-auto max-h-[50vh] space-y-4">
                {orders.length === 0 ? (
                  <p className="text-center text-sm text-slate-400 py-12">No orders placed yet</p>
                ) : (
                  orders.map((ord) => {
                    const progress = {
                      Placed: 25,
                      Packed: 50,
                      Shipped: 75,
                      Delivered: 100,
                    }[ord.status];

                    return (
                      <div
                        key={ord._id}
                        className="p-4 bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800 rounded-2xl space-y-3"
                      >
                        <div className="flex justify-between items-baseline">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                            Order Id: {ord._id}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            Total: ₹{ord.totalAmount}
                          </span>
                        </div>

                        {/* Order Items list */}
                        <div className="space-y-1.5">
                          {ord.items.map((item, idx) => (
                            <div key={idx} className="flex justify-between text-xs">
                              <span className="text-slate-650 dark:text-slate-350 truncate max-w-[200px]">
                                {item.product?.name || 'Deleted Product'}
                              </span>
                              <span className="text-slate-400 font-medium">
                                x{item.quantity} (₹{item.price})
                              </span>
                            </div>
                          ))}
                        </div>

                        {/* Delivery Info */}
                        <p className="text-[10px] text-slate-400">
                          <span className="font-bold">Address:</span> {ord.address}
                        </p>

                        {/* Progress Status Bar */}
                        <div className="space-y-1.5 pt-2">
                          <div className="flex justify-between items-center text-[10px] font-bold uppercase tracking-wider">
                            <span className="text-slate-400">Delivery Status:</span>
                            <span
                              className={{
                                Placed: 'text-blue-500',
                                Packed: 'text-amber-500',
                                Shipped: 'text-indigo-500',
                                Delivered: 'text-emerald-500',
                              }[ord.status]}
                            >
                              {ord.status}
                            </span>
                          </div>
                          
                          <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                ord.status === 'Delivered'
                                  ? 'bg-emerald-500'
                                  : ord.status === 'Shipped'
                                  ? 'bg-indigo-500'
                                  : 'bg-amber-500'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>

                        {/* Simulated Admin Control Helper */}
                        {ord.status !== 'Delivered' && (
                          <div className="pt-2 flex justify-end">
                            <button
                              onClick={() => handleSimulateOrderStatus(ord._id, ord.status)}
                              className="px-2.5 py-1 rounded bg-slate-900 text-[10px] font-bold text-white hover:bg-slate-800 transition-colors uppercase tracking-wider"
                            >
                              {ord.status === 'Placed' && 'Pack Order'}
                              {ord.status === 'Packed' && 'Ship Order'}
                              {ord.status === 'Shipped' && 'Deliver Order'}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ShopTab;
