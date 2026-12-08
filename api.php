<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

// ==========================================
// KONFIGURASI DATABASE HOSTING
// ==========================================
$host = '31.58.103.99'; 
$user = 'u8_PuVCbSvbXo'; // GANTI
$pass = 'tWxCqley!RQohgg@fCKpU1E+'; // GANTI
$db   = 's8_s8_1wztps';     // GANTI
// ==========================================

$conn = new mysqli($host, $user, $pass, $db);
if ($conn->connect_error) {
    die(json_encode(["status" => "error", "message" => "Koneksi DB gagal"]));
}

$data = json_decode(file_get_contents('php://input'), true);
$action = isset($data['action']) ? $data['action'] : '';

// 1. AKSI: TAMBAH WHITELIST (!wl)
if ($action === 'insert_wl') {
    $nama = $data['nama'];
    
    // Cek duplikat Nama
    $check = $conn->prepare("SELECT id FROM whitelist WHERE nama = ?");
    $check->bind_param("s", $nama);
    $check->execute();
    if ($check->get_result()->num_rows > 0) {
        die(json_encode(["status" => "error", "message" => "Nama sudah terdaftar di database!"]));
    }

    // Generate kode login acak 6 digit (sebagai hiasan database)
    $loginCode = str_pad(mt_rand(0, 999999), 6, '0', STR_PAD_LEFT);
    $phone = ""; // Dikosongin sesuai request
    
    $stmt = $conn->prepare("INSERT INTO whitelist (nama, phone_number, login_code) VALUES (?, ?, ?)");
    $stmt->bind_param("sss", $nama, $phone, $loginCode);
    
    if ($stmt->execute()) {
        echo json_encode(["status" => "success"]);
    } else {
        echo json_encode(["status" => "error", "message" => $conn->error]);
    }
}

// 2. AKSI: CEK WHITELIST (!cek)
elseif ($action === 'check_wl') {
    $nama = $data['nama'];
    $stmt = $conn->prepare("SELECT * FROM whitelist WHERE nama = ?");
    $stmt->bind_param("s", $nama);
    $stmt->execute();
    $result = $stmt->get_result();
    
    if ($result->num_rows > 0) {
        echo json_encode(["status" => "found", "nama" => $nama]);
    } else {
        echo json_encode(["status" => "not_found"]);
    }
}

// 3. AKSI: HAPUS WHITELIST (!delwl)
elseif ($action === 'delete_wl') {
    $nama = $data['nama'];
    $stmt = $conn->prepare("DELETE FROM whitelist WHERE nama = ?");
    $stmt->bind_param("s", $nama);
    
    if ($stmt->execute() && $stmt->affected_rows > 0) {
        echo json_encode(["status" => "success"]);
    } else {
        echo json_encode(["status" => "error", "message" => "Nama tidak ditemukan."]);
    }
}

// 4. AKSI: GANTI NAMA (!changename)
elseif ($action === 'change_name') {
    $oldName = $data['old_name'];
    $newName = $data['new_name'];
    
    $check = $conn->prepare("SELECT id FROM whitelist WHERE nama = ?");
    $check->bind_param("s", $newName);
    $check->execute();
    if ($check->get_result()->num_rows > 0) {
        die(json_encode(["status" => "error", "message" => "Nama baru sudah dipakai!"]));
    }
    
    $stmt = $conn->prepare("UPDATE whitelist SET nama = ? WHERE nama = ?");
    $stmt->bind_param("ss", $newName, $oldName);
    
    if ($stmt->execute() && $stmt->affected_rows > 0) {
        echo json_encode(["status" => "success"]);
    } else {
        echo json_encode(["status" => "error", "message" => "Nama lama tidak ditemukan."]);
    }
}
$conn->close();
?>
