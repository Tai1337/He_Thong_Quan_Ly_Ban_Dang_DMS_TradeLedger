/**
 * Danh mục địa giới hành chính Việt Nam phục vụ form đăng ký 4 cấp + tâm tọa độ mặc định trên bản đồ Leaflet.
 */
export const VIETNAM_LOCATIONS = [
  {
    name: 'TP. Hồ Chí Minh',
    center: [10.7769, 106.7009],
    districts: [
      {
        name: 'Quận 1',
        center: [10.7756, 106.7019],
        wards: ['Phường Bến Nghé', 'Phường Bến Thành', 'Phường Đa Kao', 'Phường Tân Định', 'Phường Nguyễn Thái Bình', 'Phường Phạm Ngũ Lão'],
      },
      {
        name: 'Quận 3',
        center: [10.7844, 106.6844],
        wards: ['Phường Võ Thị Sáu', 'Phường 1', 'Phường 2', 'Phường 4', 'Phường 5', 'Phường 9', 'Phường 11'],
      },
      {
        name: 'Quận 5',
        center: [10.754, 106.6634],
        wards: ['Phường 1', 'Phường 2', 'Phường 4', 'Phường 5', 'Phường 7', 'Phường 11', 'Phường 14'],
      },
      {
        name: 'Quận 7',
        center: [10.734, 106.7218],
        wards: ['Phường Tân Phong', 'Phường Tân Phú', 'Phường Phú Mỹ', 'Phường Tân Kiểng', 'Phường Bình Thuận', 'Phường Tân Thuận Đông'],
      },
      {
        name: 'Quận 10',
        center: [10.7734, 106.6675],
        wards: ['Phường 1', 'Phường 4', 'Phường 10', 'Phường 12', 'Phường 13', 'Phường 14', 'Phường 15'],
      },
      {
        name: 'Quận Bình Thạnh',
        center: [10.8106, 106.7091],
        wards: ['Phường 1', 'Phường 2', 'Phường 14', 'Phường 17', 'Phường 19', 'Phường 22', 'Phường 25', 'Phường 26'],
      },
      {
        name: 'Quận Gò Vấp',
        center: [10.8387, 106.6653],
        wards: ['Phường 1', 'Phường 3', 'Phường 5', 'Phường 7', 'Phường 10', 'Phường 11', 'Phường 14', 'Phường 16'],
      },
      {
        name: 'Quận Tân Bình',
        center: [10.8015, 106.6526],
        wards: ['Phường 1', 'Phường 2', 'Phường 4', 'Phường 10', 'Phường 12', 'Phường 13', 'Phường 15'],
      },
      {
        name: 'TP. Thủ Đức',
        center: [10.8494, 106.7537],
        wards: ['Phường Linh Trung', 'Phường Linh Xuân', 'Phường Bình Thọ', 'Phường Hiệp Bình Chánh', 'Phường Thảo Điền', 'Phường An Phú', 'Phường Tăng Nhơn Phú A'],
      },
      {
        name: 'Huyện Bình Chánh',
        center: [10.6994, 106.6067],
        wards: ['Thị trấn Tân Túc', 'Xã Bình Hưng', 'Xã Vĩnh Lộc A', 'Xã Vĩnh Lộc B', 'Xã Phạm Văn Hai', 'Xã Phong Phú'],
      },
    ],
  },
  {
    name: 'TP. Hà Nội',
    center: [21.0285, 105.8542],
    districts: [
      {
        name: 'Quận Hoàn Kiếm',
        center: [21.0285, 105.8542],
        wards: ['Phường Hàng Bạc', 'Phường Hàng Bài', 'Phường Tràng Tiền', 'Phường Cửa Nam', 'Phường Phan Chu Trinh'],
      },
      {
        name: 'Quận Ba Đình',
        center: [21.0338, 105.8142],
        wards: ['Phường Kim Mã', 'Phường Ngọc Khánh', 'Phường Liễu Giai', 'Phường Điện Biên', 'Phường Giảng Võ'],
      },
      {
        name: 'Quận Cầu Giấy',
        center: [21.0362, 105.7906],
        wards: ['Phường Dịch Vọng', 'Phường Dịch Vọng Hậu', 'Phường Nghĩa Tân', 'Phường Trung Hòa', 'Phường Yên Hòa', 'Phường Mai Dịch'],
      },
      {
        name: 'Quận Đống Đa',
        center: [21.0181, 105.8292],
        wards: ['Phường Láng Hạ', 'Phường Láng Thượng', 'Phường Ô Chợ Dừa', 'Phường Khâm Thiên', 'Phường Trung Liệt'],
      },
      {
        name: 'Quận Hai Bà Trưng',
        center: [21.0061, 105.8576],
        wards: ['Phường Bách Khoa', 'Phường Bạch Mai', 'Phường Lê Đại Hành', 'Phường Minh Khai', 'Phường Vĩnh Tuy'],
      },
      {
        name: 'Quận Thanh Xuân',
        center: [20.9938, 105.8114],
        wards: ['Phường Nhân Chính', 'Phường Khương Trung', 'Phường Thanh Xuân Trung', 'Phường Hạ Đình', 'Phường Khương Mai'],
      },
      {
        name: 'Quận Hoàng Mai',
        center: [20.9741, 105.8511],
        wards: ['Phường Hoàng Liệt', 'Phường Định Công', 'Phường Đại Kim', 'Phường Tân Mai', 'Phường Giáp Bát'],
      },
      {
        name: 'Quận Long Biên',
        center: [21.0365, 105.8935],
        wards: ['Phường Bồ Đề', 'Phường Gia Thụy', 'Phường Ngọc Lâm', 'Phường Việt Hưng', 'Phường Sài Đồng'],
      },
    ],
  },
  {
    name: 'TP. Đà Nẵng',
    center: [16.0544, 108.2022],
    districts: [
      {
        name: 'Quận Hải Châu',
        center: [16.0609, 108.2208],
        wards: ['Phường Hải Châu 1', 'Phường Thạch Thang', 'Phường Hòa Thuận Đông', 'Phường Bình Hiên', 'Phường Phước Ninh'],
      },
      {
        name: 'Quận Thanh Khê',
        center: [16.0644, 108.1872],
        wards: ['Phường Vĩnh Trung', 'Phường Tân Chính', 'Phường Chính Gián', 'Phường Xuân Hà', 'Phường An Khê'],
      },
      {
        name: 'Quận Sơn Trà',
        center: [16.0862, 108.2481],
        wards: ['Phường An Hải Bắc', 'Phường An Hải Tây', 'Phường Phước Mỹ', 'Phường Mân Thái', 'Phường Nại Hiên Đông'],
      },
      {
        name: 'Quận Ngũ Hành Sơn',
        center: [16.0051, 108.2498],
        wards: ['Phường Mỹ An', 'Phường Khuê Mỹ', 'Phường Hòa Hải', 'Phường Hòa Quý'],
      },
      {
        name: 'Quận Liên Chiểu',
        center: [16.0749, 108.1511],
        wards: ['Phường Hòa Khánh Bắc', 'Phường Hòa Khánh Nam', 'Phường Hòa Minh', 'Phường Thanh Khê Tây'],
      },
    ],
  },
  {
    name: 'Tỉnh Bình Dương',
    center: [10.9805, 106.6519],
    districts: [
      {
        name: 'TP. Thủ Dầu Một',
        center: [10.9805, 106.6519],
        wards: ['Phường Phú Cường', 'Phường Phú Hòa', 'Phường Phú Lợi', 'Phường Hiệp Thành', 'Phường Chánh Nghĩa'],
      },
      {
        name: 'TP. Dĩ An',
        center: [10.9068, 106.7694],
        wards: ['Phường Dĩ An', 'Phường Đông Hòa', 'Phường Tân Đông Hiệp', 'Phường An Bình', 'Phường Bình Thắng'],
      },
      {
        name: 'TP. Thuận An',
        center: [10.9163, 106.7003],
        wards: ['Phường Lái Thiêu', 'Phường An Phú', 'Phường Thuận Giao', 'Phường Bình Hòa', 'Phường Vĩnh Phú'],
      },
    ],
  },
  {
    name: 'Tỉnh Đồng Nai',
    center: [10.9465, 106.8427],
    districts: [
      {
        name: 'TP. Biên Hòa',
        center: [10.9574, 106.8426],
        wards: ['Phường Tân Hiệp', 'Phường Tân Phong', 'Phường Trảng Dài', 'Phường Tam Hiệp', 'Phường Long Bình', 'Phường Hố Nai'],
      },
      {
        name: 'Huyện Long Thành',
        center: [10.7881, 106.9519],
        wards: ['Thị trấn Long Thành', 'Xã An Phước', 'Xã Long Đức', 'Xã Lộc An', 'Xã Tam An'],
      },
      {
        name: 'TP. Long Khánh',
        center: [10.9351, 107.2429],
        wards: ['Phường Xuân An', 'Phường Xuân Bình', 'Phường Xuân Hòa', 'Phường Phú Bình'],
      },
    ],
  },
  {
    name: 'TP. Cần Thơ',
    center: [10.0452, 105.7469],
    districts: [
      {
        name: 'Quận Ninh Kiều',
        center: [10.0342, 105.7745],
        wards: ['Phường Tân An', 'Phường An Cư', 'Phường Xuân Khánh', 'Phường Hưng Lợi', 'Phường An Khánh'],
      },
      {
        name: 'Quận Cái Răng',
        center: [10.0005, 105.7647],
        wards: ['Phường Lê Bình', 'Phường Hưng Phú', 'Phường Hưng Thạnh', 'Phường Ba Láng'],
      },
      {
        name: 'Quận Bình Thủy',
        center: [10.0681, 105.7433],
        wards: ['Phường Bình Thủy', 'Phường An Thới', 'Phường Trà Nóc', 'Phường Long Hòa'],
      },
    ],
  },
  {
    name: 'TP. Hải Phòng',
    center: [20.8449, 106.6881],
    districts: [
      {
        name: 'Quận Ngô Quyền',
        center: [20.8561, 106.6974],
        wards: ['Phường Lạch Tray', 'Phường Gia Viên', 'Phường Cầu Đất', 'Phường Đằng Giang'],
      },
      {
        name: 'Quận Hồng Bàng',
        center: [20.8648, 106.6788],
        wards: ['Phường Hoàng Văn Thụ', 'Phường Minh Khai', 'Phường Phan Bội Châu', 'Phường Thượng Lý'],
      },
      {
        name: 'Quận Lê Chân',
        center: [20.8467, 106.6746],
        wards: ['Phường An Biên', 'Phường Cát Dài', 'Phường Kênh Dương', 'Phường Vĩnh Niệm'],
      },
    ],
  },
  {
    name: 'Tỉnh Khánh Hòa',
    center: [12.2388, 109.1967],
    districts: [
      {
        name: 'TP. Nha Trang',
        center: [12.2388, 109.1967],
        wards: ['Phường Lộc Thọ', 'Phường Phước Hòa', 'Phường Tân Lập', 'Phường Vĩnh Hải', 'Phường Vĩnh Nguyên'],
      },
      {
        name: 'TP. Cam Ranh',
        center: [11.9214, 109.1591],
        wards: ['Phường Cam Lộc', 'Phường Cam Lợi', 'Phường Cam Phú', 'Phường Ba Ngòi'],
      },
    ],
  },
  {
    name: 'Tỉnh Long An',
    center: [10.5364, 106.4133],
    districts: [
      {
        name: 'TP. Tân An',
        center: [10.5364, 106.4133],
        wards: ['Phường 1', 'Phường 2', 'Phường 3', 'Phường 4', 'Phường 6'],
      },
      {
        name: 'Huyện Bến Lức',
        center: [10.6381, 106.4926],
        wards: ['Thị trấn Bến Lức', 'Xã Mỹ Yên', 'Xã Phước Lợi', 'Xã Long Hiệp'],
      },
      {
        name: 'Huyện Đức Hòa',
        center: [10.8698, 106.4337],
        wards: ['Thị trấn Hậu Nghĩa', 'Thị trấn Đức Hòa', 'Xã Đức Hòa Hạ', 'Xã Mỹ Hạnh Nam'],
      },
    ],
  },
  {
    name: 'Tỉnh Bà Rịa - Vũng Tàu',
    center: [10.346, 107.0843],
    districts: [
      {
        name: 'TP. Vũng Tàu',
        center: [10.346, 107.0843],
        wards: ['Phường 1', 'Phường 2', 'Phường 7', 'Phường 8', 'Phường Thắng Tam', 'Phường Nguyễn An Ninh'],
      },
      {
        name: 'TP. Bà Rịa',
        center: [10.4964, 107.1684],
        wards: ['Phường Phước Trung', 'Phường Phước Hiệp', 'Phường Long Toàn', 'Phường Long Hương'],
      },
    ],
  },
];

export const STORE_CATEGORIES = [
  { value: 'TAP_HOA', label: 'Tạp hóa / Cửa hàng bán lẻ' },
  { value: 'MINI_MART', label: 'Siêu thị mini / Cửa hàng tiện lợi' },
  { value: 'DAI_LY', label: 'Đại lý cấp 2 / Sỉ tổng hợp' },
  { value: 'HORECA', label: 'Quán ăn / Nhà hàng / Café (HORECA)' },
  { value: 'KHAC', label: 'Mô hình kinh doanh khác' },
];
