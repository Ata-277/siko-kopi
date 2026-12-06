// Tema neo brutalism dengan warna senja.
// Ciri khasnya: warna flat, garis hitam tebal, bayangan keras tanpa blur.
export const Senja = {
  ink: '#1E1024', // garis, bayangan, dan teks utama
  inkSoft: '#4A3550', // teks sekunder
  bg: '#FFD6A5', // latar peach senja
  grid: 'rgba(30, 16, 36, 0.09)', // garis kotak-kotak di latar
  cream: '#FFF1DC', // isi kartu (pengganti putih)

  orange: '#FF7A3D',
  yellow: '#FFD23F',
  pink: '#FF6B9A',
  lilac: '#B69CFF',
  peach: '#FFB37A',
  purple: '#2B1638',

  border: 3,
  shadow: 4,
  radius: 12,
};

// Warna kartu bergantian supaya ramai khas neo brutalism
export const cardColors = [Senja.yellow, Senja.pink, Senja.lilac, Senja.peach];
export const colorAt = (i: number) => cardColors[i % cardColors.length];

// Aset gambar dari repo Coffee-Shop
export const Img = {
  back: require('../../assets/images/cs/back.png'),
  back2: require('../../assets/images/cs/back2.png'),
  home: require('../../assets/images/cs/bottom_btn1.png'),
  profile: require('../../assets/images/cs/bottom_btn2.png'),
  card: require('../../assets/images/cs/bottom_btn3.png'),
  settings: require('../../assets/images/cs/bottom_btn4.png'),
  cart: require('../../assets/images/cs/cart.png'),
  coffee: require('../../assets/images/cs/coffee.png'),
  coffeeBean: require('../../assets/images/cs/coffee_bean.jpg'),
  favorite: require('../../assets/images/cs/favorite_white.png'),
  intro: require('../../assets/images/cs/intro_pic.jpg'),
  qrcode: require('../../assets/images/cs/qrcode.png'),
  search: require('../../assets/images/cs/search_icon.png'),
};
