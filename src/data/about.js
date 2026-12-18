// Isi halaman About. Ubah teks di sini saja; tampilannya ada di src/ui/startMenu.js.
// Teks yang diawali "TODO:" tampil dengan tanda kuning "BELUM DIISI", supaya tidak lupa diganti.

export const ABOUT = {
  title: 'Astronomi 3D',
  tagline: 'Jelajahi Tata Surya dari seluruh sistem sampai ke satu planet.',
  course: 'Final Project Grafika Komputer 2026',

  partner: {
    name: 'Guru dan siswa IPA SMP–SMA',
    problem: [
      'Tata Surya diajarkan lewat buku dan gambar 2D yang diam, sehingga siswa sulit membayangkan rotasi dan revolusi planet.',
      'Gambar di buku tidak sesuai skala, jadi siswa salah paham tentang ukuran planet dan jarak antar planet yang sebenarnya.',
      'Fakta seperti gravitasi, panjang hari, dan panjang tahun hanya berupa angka untuk dihafal, sulit dibandingkan dan dirasakan.',
      'Fenomena alam di planet lain, seperti aurora, badai, dan musim, tidak bisa diamati di kelas, sementara alat peraga dan planetarium mahal dan tidak ada di setiap sekolah.',
    ],
  },

  solution: {
    summary:
      'Astronomi 3D adalah media belajar Tata Surya berbasis web untuk IPA SMP–SMA. Siswa tidak hanya membaca fakta, ' +
      'tetapi melihat dan mencobanya sendiri dalam 3D, langsung dari browser tanpa instalasi.',
    points: [
      'Tata Surya 3D dengan tekstur asli NASA: Matahari dan 8 planet berputar dan mengorbit, dengan kemiringan sumbu yang benar.',
      'Klik planet untuk melihat fakta, lalu uji gravitasinya: dua bola dijatuhkan berdampingan di planet itu dan di Bumi.',
      'Fenomena alam tiap planet, misalnya aurora, badai debu Mars, musim miring Uranus, dan Great Dark Spot Neptunus, lengkap dengan penjelasan dan video asli NASA.',
      'Tombol skala asli menunjukkan jarak dan ukuran sebenarnya, supaya siswa paham mengapa gambar di buku tidak pernah sesuai skala.',
      'Bandingkan dua benda langit berdampingan, atur kecepatan animasi, dan jelajahi dengan mouse atau tombol WASD.',
    ],
  },

  credits: 'Dibuat dengan Three.js + Vite · Tekstur: Solar System Scope (CC BY 4.0), ESO / S. Brunier (CC BY 4.0) · Video dan foto asli: NASA.',

  // Pembagian kerja. "shared: true" = kartu lebar untuk pekerjaan bersama.
  team: [
    {
      name: 'Bramantya Saputra',
      nrp: '5025241098',
      role: 'Planet: Bumi (dan Bulan) & Mars',
      work: ['Bumi, Bulan, dan Mars', 'Tampilan fokus planet: panel info dan uji gravitasi', 'Fenomena aurora dan badai debu, dengan video asli', 'Tombol skala, re-center, dan compare view', 'Membantu fix permukaan Matahari dan solar flare'],
    },
    {
      name: 'Uwais Achmad',
      nrp: '5025241103',
      role: 'Planet: Uranus & Neptunus',
      work: ['Uranus dan Neptunus beserta teksturnya', 'Fenomena musim Uranus dan Great Dark Spot, dengan video asli', 'Slider kecepatan dan gerak WASD'],
    },
    {
      name: 'Aminudin Wijaya',
      nrp: '5025241242',
      role: 'Planet: Merkurius & Venus',
      work: ['Merkurius dan Venus beserta atmosfernya', 'Fenomena Merkurius dan Venus, dengan video asli', 'Tampilan tombol fenomena dan navigasi antar planet'],
    },
    {
      name: 'Farrel Jevanius Tjandra',
      nrp: '5025241259',
      role: 'Planet: Jupiter & Saturnus',
      work: ['Jupiter dan Saturnus beserta cincinnya', 'Fenomena Jupiter dan Saturnus, dengan video asli', 'Detail permukaan Matahari dan solar flare', 'Membantu fix tampilan fokus planet dan uji gravitasi'],
    },
    {
      name: 'Semua anggota',
      shared: true,
      role: 'Pekerjaan bersama',
      work: ['Perencanaan, pengujian, laporan, dan video demo', 'Perbaikan Matahari dan tampilan (UI)'],
    },
  ],
};
