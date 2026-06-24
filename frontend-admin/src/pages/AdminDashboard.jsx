import { useState, useEffect } from 'react'
import { ethers } from 'ethers'

const FACTORY_ABI = [
  "function createAuction(uint256 _minBid, uint256 _biddingTime, uint256 _revealTime, string memory _assetId) external returns (address)",
  "event AuctionCreated(address indexed contractAddress, address indexed seller, string assetId)",
  "function getDeployedAuctions() external view returns (address[] memory)"
];

const DEFAULT_FACTORY_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

export default function AdminDashboard({ 
  walletConnected, 
  walletAddress, 
  onConnectWallet,
  showToast,
  triggerLoading 
}) {
  const [factoryAddress, setFactoryAddress] = useState(DEFAULT_FACTORY_ADDRESS)
  const [assetName, setAssetName] = useState('')
  const [assetDescription, setAssetDescription] = useState('')
  const [assetType, setAssetType] = useState('Core Data')
  const [assetImage, setAssetImage] = useState('')
  const [minBidEth, setMinBidEth] = useState('0.05')
  const [biddingDurationSec, setBiddingDurationSec] = useState('3600') // 1 hour default
  const [revealDurationSec, setRevealDurationSec] = useState('1800')   // 30 min default
  const [generatedId, setGeneratedId] = useState('')

  useEffect(() => {
    generateRandomId()
  }, [])

  const generateRandomId = () => {
    const chars = '0123456789ABCDEF'
    let result = '0x'
    for (let i = 0; i < 8; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setGeneratedId(result)
  }

  const handleDeployAuction = async (e) => {
    e.preventDefault()

    if (!walletConnected) {
      if (showToast) showToast('Silakan hubungkan dompet MetaMask Anda terlebih dahulu.', 'warning')
      return
    }

    if (typeof window.ethereum === 'undefined') {
      if (showToast) showToast('MetaMask tidak terdeteksi!', 'error')
      return
    }

    const token = localStorage.getItem('token')
    if (!token) {
      if (showToast) showToast('Sesi Anda telah kedaluwarsa. Silakan masuk (login) kembali.', 'error')
      return
    }

    if (triggerLoading) await triggerLoading('Memulai transaksi deployment LelangSealedBid melalui factory...')

    try {
      const provider = new ethers.BrowserProvider(window.ethereum)
      const signer = await provider.getSigner()

      // 1. Panggil Factory Contract
      const factoryContract = new ethers.Contract(factoryAddress, FACTORY_ABI, signer)
      const minBidWei = ethers.parseEther(minBidEth)
      const biddingTime = parseInt(biddingDurationSec)
      const revealTime = parseInt(revealDurationSec)

      if (showToast) showToast('Menunggu tanda tangan transaksi MetaMask...', 'info')
      
      const tx = await factoryContract.createAuction(
        minBidWei,
        biddingTime,
        revealTime,
        generatedId
      )

      if (showToast) showToast('Mendaftarkan transaksi ke jaringan. Harap tunggu konfirmasi...', 'info')
      const receipt = await tx.wait()

      // 2. Ambil alamat contract anak dari log event
      let childContractAddress = ''
      for (const log of receipt.logs) {
        try {
          const parsedLog = factoryContract.interface.parseLog(log)
          if (parsedLog.name === 'AuctionCreated') {
            childContractAddress = parsedLog.args.contractAddress
            break
          }
        } catch (err) {
          // Abaikan jika log tidak cocok
        }
      }

      if (!childContractAddress) {
        throw new Error('Gagal mendapatkan alamat contract anak dari log transaksi.')
      }

      if (showToast) showToast(`Smart Contract dideploy di: ${childContractAddress}`, 'success')
      if (triggerLoading) await triggerLoading('Sinkronisasi metadata aset lelang ke Backend API...')

      // 3. Kirim ke Backend API dengan Header Otorisasi JWT
      const biddingEnd = new Date(Date.now() + biddingTime * 1000).toISOString()
      const revealEnd = new Date(Date.now() + (biddingTime + revealTime) * 1000).toISOString()

      const response = await fetch('http://localhost:5000/api/assets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          id: generatedId,
          name: assetName,
          description: assetDescription,
          image: assetImage || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=800',
          type: assetType,
          standard: 'ERC-721',
          biddingEnd,
          revealEnd,
          contractAddress: childContractAddress
        })
      })

      const responseData = await response.json()
      if (!response.ok) {
        throw new Error(responseData.error || 'Gagal menyimpan lelang ke database backend.')
      }

      if (showToast) showToast('Aset lelang baru berhasil dirilis ke Marketplace!', 'success')
      
      // Reset form
      setAssetName('')
      setAssetDescription('')
      setAssetImage('')
      generateRandomId()
    } catch (error) {
      console.error(error)
      if (showToast) showToast(error.message || 'Terjadi kesalahan saat deploy.', 'error')
    }
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-300 max-w-[680px] mx-auto w-full">
      {/* Header */}
      <div className="border-b border-outline-variant/10 pb-6 mb-6 text-center">
        <div className="flex flex-col gap-1.5 items-center">
          <div className="font-label-mono text-[10px] text-primary uppercase tracking-[0.2em] font-semibold">
            Consortium Owner Control
          </div>
          <h1 className="font-headline-xl text-2xl sm:text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-primary via-secondary to-primary uppercase tracking-wider leading-none">
            Dasbor Admin & Rilis Lelang
          </h1>
          <p className="text-on-surface-variant font-label-mono text-xs mt-2 max-w-[500px]">
            Otomatisasi pembuatan lelang (Factory Pattern) secara on-chain dan sinkronisasi ke off-chain database.
          </p>
        </div>
      </div>

      {/* Main Admin Form Card */}
      <div className="glass-panel border border-primary/25 p-5 md:p-8 flex flex-col gap-6 relative shadow-[0_8px_32px_rgba(0,0,0,0.5)] rounded-xl">
        <div className="absolute top-0 right-0 w-16 h-16 border-t border-r border-primary/30 opacity-50 rounded-tr-xl"></div>
        
        <div className="flex items-center justify-between border-b border-outline-variant/20 pb-4">
          <h3 className="font-stats-display text-sm sm:text-base text-on-surface flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-xl">admin_panel_settings</span>
            Buat Lelang Baru (Dynamic Deployment)
          </h3>
          <span className="font-label-mono text-[9px] text-primary bg-primary/10 px-2 py-0.5 border border-primary/20">ADMIN ONLY</span>
        </div>

        <form className="flex flex-col gap-5" onSubmit={handleDeployAuction}>
          {/* Factory Contract Config */}
          <div className="flex flex-col gap-2 bg-black/40 p-4 border border-white/5 rounded-lg">
            <label className="font-label-mono text-[10px] text-primary font-bold uppercase tracking-wider">
              Alamat Lelang Factory Contract (On-Chain)
            </label>
            <input 
              type="text" 
              required
              value={factoryAddress}
              onChange={(e) => setFactoryAddress(e.target.value)}
              className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface font-mono text-xs p-3 rounded outline-none"
              placeholder="0x..."
            />
            <p className="font-caption text-[10px] text-on-surface-variant/60 leading-relaxed">
              * Pastikan contract `LelangFactory` sudah terdeploy di localhost/Ganache dan alamatnya sama dengan kolom di atas.
            </p>
          </div>

          {/* Asset ID (Read-only/Generated) */}
          <div className="flex flex-col gap-2">
            <div className="flex justify-between items-center">
              <label className="font-label-mono text-[10px] text-outline">ID ASET LEBAR (GENERATED)</label>
              <button 
                type="button" 
                onClick={generateRandomId}
                className="text-primary hover:text-secondary text-[11px] font-label-mono flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-xs">refresh</span> Regenerate
              </button>
            </div>
            <input 
              type="text" 
              readOnly 
              value={generatedId}
              className="w-full bg-surface-container-highest/50 border border-outline-variant/35 text-primary/80 font-mono text-xs p-3 rounded cursor-not-allowed outline-none"
            />
          </div>

          {/* Name & Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-2">
              <label className="font-label-mono text-[10px] text-outline">Nama Aset (Contoh: Mobil Tesla Model X)</label>
              <input 
                type="text" 
                required
                value={assetName}
                onChange={(e) => setAssetName(e.target.value)}
                className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface text-xs p-3 rounded-lg outline-none"
                placeholder="Masukkan Nama Aset"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="font-label-mono text-[10px] text-outline">Kategori / Tipe Aset</label>
              <select
                value={assetType}
                onChange={(e) => setAssetType(e.target.value)}
                className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface font-label-mono text-xs p-3 rounded-lg outline-none cursor-pointer"
              >
                <option value="Core Data">Core Data</option>
                <option value="Quantum CPU">Quantum CPU</option>
                <option value="Real Estate">Real Estate</option>
                <option value="Vehicle">Vehicle (Mobil/Kendaraan)</option>
                <option value="Luxury Asset">Luxury Asset</option>
              </select>
            </div>
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2">
            <label className="font-label-mono text-[10px] text-outline">Deskripsi Aset</label>
            <textarea 
              rows="3"
              value={assetDescription}
              onChange={(e) => setAssetDescription(e.target.value)}
              className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface text-xs p-3 rounded-lg outline-none resize-none"
              placeholder="Jelaskan spesifikasi detail aset lelang..."
            />
          </div>

          {/* Image URL */}
          <div className="flex flex-col gap-2">
            <label className="font-label-mono text-[10px] text-outline">URL Gambar Aset</label>
            <input 
              type="url" 
              value={assetImage}
              onChange={(e) => setAssetImage(e.target.value)}
              className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface text-xs p-3 rounded-lg outline-none"
              placeholder="https://images.unsplash.com/... atau kosongkan untuk default"
            />
          </div>

          {/* Min Bid & Durations */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="flex flex-col gap-2">
              <label className="font-label-mono text-[10px] text-outline">Harga Minimal (ETH)</label>
              <div className="relative">
                <input 
                  type="number" 
                  step="0.01"
                  required
                  value={minBidEth}
                  onChange={(e) => setMinBidEth(e.target.value)}
                  className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface font-mono text-xs p-3 rounded-lg outline-none pr-10"
                  placeholder="0.05"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 font-label-mono text-[10px] text-outline">ETH</span>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <label className="font-label-mono text-[10px] text-outline">Durasi Bidding (Detik)</label>
              <input 
                type="number" 
                required
                value={biddingDurationSec}
                onChange={(e) => setBiddingDurationSec(e.target.value)}
                className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface font-mono text-xs p-3 rounded-lg outline-none"
                placeholder="3600 (1 jam)"
              />
            </div>
            <div className="flex flex-col gap-2">
              <label className="font-label-mono text-[10px] text-outline">Durasi Reveal (Detik)</label>
              <input 
                type="number" 
                required
                value={revealDurationSec}
                onChange={(e) => setRevealDurationSec(e.target.value)}
                className="w-full bg-surface-container-highest border border-outline-variant focus:border-primary text-on-surface font-mono text-xs p-3 rounded-lg outline-none"
                placeholder="1800 (30 menit)"
              />
            </div>
          </div>

          {/* Warning Block */}
          {!walletConnected && (
            <div className="bg-error/10 border-l-4 border-error p-4 flex gap-3 items-start rounded-r-lg animate-pulse">
              <span className="material-symbols-outlined text-error mt-0.5 text-base">warning</span>
              <div>
                <div className="font-label-mono text-[10px] text-error font-bold">DOMPET DISKONEK</div>
                <p className="font-body-md text-[11px] text-on-surface-variant/80 mt-0.5 leading-relaxed">
                  MetaMask harus terhubung agar Anda dapat berinteraksi dengan factory contract untuk rilis lelang.
                </p>
              </div>
            </div>
          )}

          {/* Action Deploy Button */}
          <button
            type="submit"
            className="w-full bg-primary text-on-primary hover:bg-secondary hover:text-on-secondary font-label-mono text-xs sm:text-sm uppercase tracking-widest font-bold py-4 px-6 border border-primary/20 shadow-[0_0_20px_rgba(173,198,255,0.2)] hover:shadow-[0_0_30px_rgba(173,198,255,0.4)] transition-all flex items-center justify-center gap-2 mt-2 active:scale-[0.98] cursor-pointer rounded-lg"
          >
            <span className="material-symbols-outlined text-lg">rocket_launch</span>
            Deploy & Rilis Lelang Baru
          </button>
        </form>
      </div>
    </div>
  )
}
