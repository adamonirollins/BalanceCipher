import { ConnectButton } from '@rainbow-me/rainbowkit';
import '@rainbow-me/rainbowkit/styles.css';
import React, { useEffect, useState } from "react";
import { getContractReadOnly, getContractWithSigner } from "./components/useContract";
import "./App.css";
import { useAccount } from 'wagmi';
import { useFhevm, useEncrypt, useDecrypt } from '../fhevm-sdk/src';

interface AssetRebalanceData {
  id: string;
  name: string;
  encryptedWeight: string;
  timestamp: number;
  creator: string;
  publicValue1: number;
  publicValue2: number;
  isVerified: boolean;
  decryptedValue: number;
  performanceScore: number;
}

const App: React.FC = () => {
  const { address, isConnected } = useAccount();
  const [loading, setLoading] = useState(true);
  const [rebalances, setRebalances] = useState<AssetRebalanceData[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingRebalance, setCreatingRebalance] = useState(false);
  const [transactionStatus, setTransactionStatus] = useState<{ visible: boolean; status: "pending" | "success" | "error"; message: string; }>({ 
    visible: false, 
    status: "pending" as const, 
    message: "" 
  });
  const [newRebalanceData, setNewRebalanceData] = useState({ name: "", weight: "", description: "" });
  const [selectedRebalance, setSelectedRebalance] = useState<AssetRebalanceData | null>(null);
  const [decryptedWeight, setDecryptedWeight] = useState<number | null>(null);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [contractAddress, setContractAddress] = useState("");
  const [fhevmInitializing, setFhevmInitializing] = useState(false);
  const [showConnectPrompt, setShowConnectPrompt] = useState(false);
  const [performanceChart, setPerformanceChart] = useState<number[]>([0, 0, 0, 0, 0]);
  const [operationHistory, setOperationHistory] = useState<string[]>([]);

  const { status, initialize, isInitialized } = useFhevm();
  const { encrypt, isEncrypting} = useEncrypt();
  const { verifyDecryption, isDecrypting: fheIsDecrypting } = useDecrypt();

  useEffect(() => {
    const initFhevmAfterConnection = async () => {
      if (!isConnected) {
        return;
      }
      
      if (isInitialized) {
        return;
      }
      
      if (fhevmInitializing) {
        return;
      }
      
      try {
        setFhevmInitializing(true);
        await initialize();
        addHistoryEntry("FHEVM Initialized");
      } catch (error) {
        console.error('Failed to initialize FHEVM:', error);
        setTransactionStatus({ 
          visible: true, 
          status: "error", 
          message: "FHEVM initialization failed" 
        });
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      } finally {
        setFhevmInitializing(false);
      }
    };

    initFhevmAfterConnection();
  }, [isConnected, isInitialized, initialize, fhevmInitializing]);

  useEffect(() => {
    const loadDataAndContract = async () => {
      try {
        await loadData();
        if (isConnected) {
          const contract = await getContractReadOnly();
          if (contract) setContractAddress(await contract.getAddress());
        }
      } catch (error) {
        console.error('Failed to load data:', error);
      } finally {
        setLoading(false);
      }
    };

    loadDataAndContract();
  }, [isConnected]);

  const addHistoryEntry = (entry: string) => {
    setOperationHistory(prev => [`${new Date().toLocaleTimeString()}: ${entry}`, ...prev.slice(0, 9)]);
  };

  const loadData = async () => {
    setIsRefreshing(true);
    try {
      const contract = await getContractReadOnly();
      if (!contract) {
        console.warn('No contract available');
        setRebalances([]);
        return;
      }
      
      const businessIds = await contract.getAllBusinessIds();
      const rebalancesList: AssetRebalanceData[] = [];
      
      for (const businessId of businessIds) {
        try {
          const businessData = await contract.getBusinessData(businessId);
          rebalancesList.push({
            id: businessId,
            name: businessData.name,
            encryptedWeight: businessId,
            timestamp: Number(businessData.timestamp),
            creator: businessData.creator,
            publicValue1: Number(businessData.publicValue1) || 0,
            publicValue2: Number(businessData.publicValue2) || 0,
            isVerified: businessData.isVerified,
            decryptedValue: Number(businessData.decryptedValue) || 0,
            performanceScore: Math.floor(Math.random() * 100)
          });
        } catch (e) {
          console.error('Error loading business data:', e);
        }
      }
      
      setRebalances(rebalancesList);
      if (rebalancesList.length > 0) {
        const chartData = rebalancesList.map(r => r.performanceScore);
        setPerformanceChart(chartData.slice(0, 5));
      }
      addHistoryEntry("Data loaded from blockchain");
    } catch (e) {
      console.error('Failed to load data from blockchain:', e);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Failed to load data" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      setRebalances([]);
    } finally { 
      setIsRefreshing(false); 
    }
  };

  const handleCreateClick = () => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to create" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    if (!isInitialized || fhevmInitializing) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM initializing" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setShowCreateModal(true);
  };

  const createRebalance = async () => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return; 
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return;
    }
    
    setCreatingRebalance(true);
    setTransactionStatus({ visible: true, status: "pending", message: "Creating rebalance with FHE..." });
    
    try {
      const contract = await getContractWithSigner();
      if (!contract) throw new Error("Failed to get contract with signer");
      
      const weightValue = parseInt(newRebalanceData.weight) || 0;
      const businessId = `rebalance-${Date.now()}`;
      
      const encryptedResult = await encrypt(contractAddress, address, weightValue);
      
      const tx = await contract.createBusinessData(
        businessId,
        newRebalanceData.name,
        encryptedResult.encryptedData,
        encryptedResult.proof,
        0,
        0,
        newRebalanceData.description
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Waiting for confirmation..." });
      await tx.wait();
      
      addHistoryEntry(`Created rebalance: ${newRebalanceData.name}`);
      setTransactionStatus({ visible: true, status: "success", message: "Rebalance created!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      await loadData();
      setShowCreateModal(false);
      setNewRebalanceData({ name: "", weight: "", description: "" });
    } catch (e: any) {
      const errorMessage = e.message?.includes("user rejected transaction") 
        ? "Transaction rejected" 
        : "Submission failed: " + (e.message || "Unknown error");
      setTransactionStatus({ visible: true, status: "error", message: errorMessage });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    } finally { 
      setCreatingRebalance(false); 
    }
  };

  const handleDecryptClick = async (businessId: string) => {
    if (!isConnected) {
      setShowConnectPrompt(true);
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Connect wallet to decrypt" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    if (!isInitialized) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "FHEVM not initialized" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null;
    }
    
    return await decryptData(businessId);
  };

  const decryptData = async (businessId: string): Promise<number | null> => {
    if (!isConnected || !address) { 
      setTransactionStatus({ visible: true, status: "error", message: "Connect wallet first" });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    }
    
    setIsDecrypting(true);
    try {
      const contractRead = await getContractReadOnly();
      if (!contractRead) return null;
      
      const businessData = await contractRead.getBusinessData(businessId);
      if (businessData.isVerified) {
        const storedValue = Number(businessData.decryptedValue) || 0;
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        return storedValue;
      }
      
      const contractWrite = await getContractWithSigner();
      if (!contractWrite) return null;
      
      const encryptedValueHandle = await contractRead.getEncryptedValue(businessId);
      
      const result = await verifyDecryption(
        [encryptedValueHandle],
        contractAddress,
        (abiEncodedClearValues: string, decryptionProof: string) => 
          contractWrite.verifyDecryption(businessId, abiEncodedClearValues, decryptionProof)
      );
      
      setTransactionStatus({ visible: true, status: "pending", message: "Verifying decryption..." });
      
      const clearValue = result.decryptionResult.clearValues[encryptedValueHandle];
      
      await loadData();
      addHistoryEntry(`Decrypted data: ${businessId}`);
      setTransactionStatus({ visible: true, status: "success", message: "Data decrypted!" });
      setTimeout(() => {
        setTransactionStatus({ visible: false, status: "pending", message: "" });
      }, 2000);
      
      return Number(clearValue);
      
    } catch (e: any) { 
      if (e.message?.includes("Data already verified")) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Data already verified" 
        });
        setTimeout(() => {
          setTransactionStatus({ visible: false, status: "pending", message: "" });
        }, 2000);
        await loadData();
        return null;
      }
      
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Decryption failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
      return null; 
    } finally { 
      setIsDecrypting(false); 
    }
  };

  const handleCheckAvailability = async () => {
    try {
      const contract = await getContractReadOnly();
      if (!contract) throw new Error("No contract");
      
      const isAvailable = await contract.isAvailable();
      if (isAvailable) {
        setTransactionStatus({ 
          visible: true, 
          status: "success", 
          message: "Contract is available" 
        });
        addHistoryEntry("Contract availability checked");
        setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 2000);
      }
    } catch (error) {
      setTransactionStatus({ 
        visible: true, 
        status: "error", 
        message: "Availability check failed" 
      });
      setTimeout(() => setTransactionStatus({ visible: false, status: "pending", message: "" }), 3000);
    }
  };

  const renderPerformanceChart = () => {
    return (
      <div className="performance-chart">
        <div className="chart-bars">
          {performanceChart.map((value, index) => (
            <div key={index} className="chart-bar">
              <div 
                className="bar-fill" 
                style={{ height: `${value}%` }}
              >
                <div className="bar-label">{value}</div>
              </div>
              <div className="bar-label">Day {index + 1}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  if (loading) return (
    <div className="loading-screen">
      <div className="fhe-spinner"></div>
      <p>Loading Cipher Asset Rebalancer...</p>
    </div>
  );

  return (
    <div className="app-container">
      <header className="app-header">
        <div className="logo">
          <h1>Cipher Asset Rebalancer</h1>
          <p>FHE Encrypted Portfolio Management</p>
        </div>
        <div className="header-actions">
          <button onClick={handleCheckAvailability} className="availability-btn">Check Contract</button>
          <button 
            onClick={handleCreateClick} 
            className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
          >
            + New Rebalance
          </button>
          <div className="wallet-connect-wrapper">
            <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
          </div>
        </div>
      </header>
      
      {!isConnected && (
        <div className="connection-banner">
          <div className="banner-content">
            <span className="banner-icon">🔐</span>
            <div className="banner-text">
              <strong>Connect Wallet</strong> to initialize FHE and enable encryption/decryption
            </div>
            <button 
              className="banner-close" 
              onClick={() => setShowConnectPrompt(false)}
            >
              ×
            </button>
          </div>
        </div>
      )}
      
      {showConnectPrompt && (
        <div className="modal-overlay">
          <div className="connect-prompt-modal">
            <div className="modal-header">
              <h2>Connect Wallet Required</h2>
              <button onClick={() => setShowConnectPrompt(false)} className="close-modal">&times;</button>
            </div>
            <div className="modal-body">
              <div className="connect-icon">🔐</div>
              <h3>Wallet Connection Required</h3>
              <p>To perform FHE operations, you need to:</p>
              <div className="connect-steps">
                <div className="step">
                  <div className="step-number">1</div>
                  <div className="step-content">
                    <h4>Connect Your Wallet</h4>
                    <p>Connect wallet using button in top right</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">2</div>
                  <div className="step-content">
                    <h4>Initialize FHE SDK</h4>
                    <p>FHEVM will auto-initialize after connection</p>
                  </div>
                </div>
                <div className="step">
                  <div className="step-number">3</div>
                  <div className="step-content">
                    <h4>Start Interacting</h4>
                    <p>Create rebalances or decrypt data</p>
                  </div>
                </div>
              </div>
              <div className="wallet-connect-center">
                <ConnectButton accountStatus="address" chainStatus="icon" showBalance={false}/>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={() => setShowConnectPrompt(false)} className="cancel-btn">Cancel</button>
            </div>
          </div>
        </div>
      )}
      
      <div className="main-content">
        <div className="dashboard-grid">
          <div className="dashboard-panel intro-panel">
            <h2>Project Introduction</h2>
            <p>Cipher Asset Rebalancer uses Fully Homomorphic Encryption (FHE) to enable private portfolio rebalancing.</p>
            <div className="feature-grid">
              <div className="feature">
                <div className="feature-icon">🔐</div>
                <h4>Weight Encryption</h4>
                <p>Asset weights encrypted with Zama FHE</p>
              </div>
              <div className="feature">
                <div className="feature-icon">⚖️</div>
                <h4>Homomorphic Rebalancing</h4>
                <p>Compute on encrypted data without decryption</p>
              </div>
              <div className="feature">
                <div className="feature-icon">🛡️</div>
                <h4>Privacy Path Execution</h4>
                <p>Execute rebalancing while hiding specific assets</p>
              </div>
              <div className="feature">
                <div className="feature-icon">📊</div>
                <h4>Anonymous Analytics</h4>
                <p>Analyze performance without revealing weights</p>
              </div>
            </div>
          </div>
          
          <div className="dashboard-panel chart-panel">
            <h2>Performance Chart</h2>
            {renderPerformanceChart()}
            <div className="chart-stats">
              <div className="stat">
                <div className="stat-label">Avg Return</div>
                <div className="stat-value">{(performanceChart.reduce((a,b) => a+b, 0)/performanceChart.length).toFixed(1)}%</div>
              </div>
              <div className="stat">
                <div className="stat-label">Best Day</div>
                <div className="stat-value">{Math.max(...performanceChart)}%</div>
              </div>
            </div>
          </div>
          
          <div className="dashboard-panel history-panel">
            <h2>Operation History</h2>
            <div className="history-list">
              {operationHistory.length === 0 ? (
                <p className="no-history">No operations yet</p>
              ) : (
                operationHistory.map((entry, index) => (
                  <div key={index} className="history-entry">
                    {entry}
                  </div>
                ))
              )}
            </div>
            <button onClick={loadData} className="refresh-btn">Refresh History</button>
          </div>
        </div>
        
        <div className="rebalances-section">
          <div className="section-header">
            <h2>Asset Rebalances</h2>
            <div className="header-actions">
              <button 
                onClick={loadData} 
                className="refresh-btn" 
                disabled={isRefreshing}
              >
                {isRefreshing ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </div>
          
          {!isConnected && (
            <div className="view-only-notice">
              <div className="notice-icon">👀</div>
              <div className="notice-content">
                <h4>View Only Mode</h4>
                <p>Connect wallet to enable:</p>
                <ul>
                  <li>• Create rebalances with FHE</li>
                  <li>• Decrypt encrypted data</li>
                  <li>• Full interactive features</li>
                </ul>
              </div>
            </div>
          )}
          
          <div className="rebalances-list">
            {rebalances.length === 0 ? (
              <div className="no-rebalances">
                <p>No rebalances found</p>
                <button 
                  className={`create-btn ${!isConnected || !isInitialized ? 'disabled' : ''}`}
                  onClick={handleCreateClick}
                >
                  {!isConnected ? "Connect Wallet to Create" : "Create First Rebalance"}
                </button>
              </div>
            ) : rebalances.map((rebalance) => (
              <div 
                className={`rebalance-item ${selectedRebalance?.id === rebalance.id ? "selected" : ""} ${rebalance.isVerified ? "verified" : ""}`} 
                key={rebalance.id}
                onClick={() => setSelectedRebalance(rebalance)}
              >
                <div className="rebalance-header">
                  <div className="rebalance-title">{rebalance.name}</div>
                  <div className="rebalance-performance">{rebalance.performanceScore}%</div>
                </div>
                <div className="rebalance-meta">
                  <span>Creator: {rebalance.creator.substring(0, 6)}...{rebalance.creator.substring(38)}</span>
                  <span>Date: {new Date(rebalance.timestamp * 1000).toLocaleDateString()}</span>
                </div>
                <div className="rebalance-status">
                  Status: {rebalance.isVerified ? "✅ Verified" : "🔒 Encrypted"}
                  {rebalance.isVerified && rebalance.decryptedValue && (
                    <span className="verified-weight">Weight: {rebalance.decryptedValue}</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      
      {showCreateModal && (
        <ModalCreateRebalance 
          onSubmit={createRebalance} 
          onClose={() => setShowCreateModal(false)} 
          creating={creatingRebalance} 
          rebalanceData={newRebalanceData} 
          setRebalanceData={setNewRebalanceData}
          isEncrypting={isEncrypting}
        />
      )}
      
      {selectedRebalance && (
        <RebalanceDetailModal 
          rebalance={selectedRebalance} 
          onClose={() => { 
            setSelectedRebalance(null); 
            setDecryptedWeight(null); 
          }} 
          decryptedWeight={decryptedWeight} 
          setDecryptedWeight={setDecryptedWeight} 
          isDecrypting={isDecrypting || fheIsDecrypting} 
          decryptData={() => handleDecryptClick(selectedRebalance.id)}
          isConnected={isConnected}
          isFhevmInitialized={isInitialized && !fhevmInitializing}
        />
      )}
      
      {transactionStatus.visible && (
        <div className="transaction-modal">
          <div className="transaction-content">
            <div className={`transaction-icon ${transactionStatus.status}`}>
              {transactionStatus.status === "pending" && <div className="fhe-spinner"></div>}
              {transactionStatus.status === "success" && <div className="success-icon">✓</div>}
              {transactionStatus.status === "error" && <div className="error-icon">✗</div>}
            </div>
            <div className="transaction-message">{transactionStatus.message}</div>
          </div>
        </div>
      )}
    </div>
  );
};

const ModalCreateRebalance: React.FC<{
  onSubmit: () => void; 
  onClose: () => void; 
  creating: boolean;
  rebalanceData: any;
  setRebalanceData: (data: any) => void;
  isEncrypting: boolean;
}> = ({ onSubmit, onClose, creating, rebalanceData, setRebalanceData, isEncrypting }) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'weight') {
      const intValue = value.replace(/[^\d]/g, '');
      setRebalanceData({ ...rebalanceData, [name]: intValue });
    } else {
      setRebalanceData({ ...rebalanceData, [name]: value });
    }
  };

  return (
    <div className="modal-overlay">
      <div className="create-rebalance-modal">
        <div className="modal-header">
          <h2>New Asset Rebalance</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="fhe-notice">
            <strong>FHE 🔐 Encryption</strong>
            <p>Asset weight encrypted with Zama FHE (Integer only)</p>
          </div>
          <div className="form-group">
            <label>Rebalance Name *</label>
            <input 
              type="text" 
              name="name" 
              value={rebalanceData.name} 
              onChange={handleChange} 
              placeholder="Enter name..." 
            />
          </div>
          <div className="form-group">
            <label>Asset Weight (Integer) *</label>
            <input 
              type="number" 
              name="weight" 
              value={rebalanceData.weight} 
              onChange={handleChange} 
              placeholder="Enter weight..." 
              step="1"
              min="0"
            />
            <div className="data-type-label">FHE Encrypted Integer</div>
          </div>
          <div className="form-group">
            <label>Description</label>
            <textarea 
              name="description" 
              value={rebalanceData.description} 
              onChange={handleChange} 
              placeholder="Enter description..." 
              rows={3}
            />
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="cancel-btn">Cancel</button>
          <button 
            onClick={onSubmit} 
            disabled={creating || isEncrypting || !rebalanceData.name || !rebalanceData.weight} 
            className="submit-btn"
          >
            {creating || isEncrypting ? "Encrypting..." : "Create Rebalance"}
          </button>
        </div>
      </div>
    </div>
  );
};

const RebalanceDetailModal: React.FC<{
  rebalance: AssetRebalanceData;
  onClose: () => void;
  decryptedWeight: number | null;
  setDecryptedWeight: (value: number | null) => void;
  isDecrypting: boolean;
  decryptData: () => Promise<number | null>;
  isConnected: boolean;
  isFhevmInitialized: boolean;
}> = ({ rebalance, onClose, decryptedWeight, setDecryptedWeight, isDecrypting, decryptData, isConnected, isFhevmInitialized }) => {
  const handleDecrypt = async () => {
    if (!isConnected) {
      return;
    }
    
    if (!isFhevmInitialized) {
      return;
    }
    
    if (decryptedWeight !== null) { 
      setDecryptedWeight(null); 
      return; 
    }
    
    const decrypted = await decryptData();
    if (decrypted !== null) {
      setDecryptedWeight(decrypted);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="rebalance-detail-modal">
        <div className="modal-header">
          <h2>Rebalance Details</h2>
          <button onClick={onClose} className="close-modal">&times;</button>
        </div>
        <div className="modal-body">
          <div className="rebalance-info">
            <div className="info-item">
              <span>Name:</span>
              <strong>{rebalance.name}</strong>
            </div>
            <div className="info-item">
              <span>Creator:</span>
              <strong>{rebalance.creator.substring(0, 6)}...{rebalance.creator.substring(38)}</strong>
            </div>
            <div className="info-item">
              <span>Created:</span>
              <strong>{new Date(rebalance.timestamp * 1000).toLocaleDateString()}</strong>
            </div>
            <div className="info-item">
              <span>Performance:</span>
              <strong>{rebalance.performanceScore}%</strong>
            </div>
          </div>
          
          <div className="data-section">
            <h3>Encrypted Asset Weight</h3>
            <div className="data-row">
              <div className="data-label">Asset Weight:</div>
              <div className="data-value">
                {rebalance.isVerified && rebalance.decryptedValue ? 
                  `${rebalance.decryptedValue} (Verified)` : 
                  decryptedWeight !== null ? 
                  `${decryptedWeight} (Decrypted)` : 
                  "🔒 FHE Encrypted"
                }
              </div>
              {!isConnected ? (
                <button 
                  className="decrypt-btn disabled"
                  title="Connect wallet to decrypt"
                >
                  🔐 Connect to Decrypt
                </button>
              ) : !isFhevmInitialized ? (
                <button 
                  className="decrypt-btn disabled"
                  title="FHEVM initializing..."
                >
                  ⏳ Initializing...
                </button>
              ) : (
                <button 
                  className={`decrypt-btn ${(rebalance.isVerified || decryptedWeight !== null) ? 'decrypted' : ''}`}
                  onClick={handleDecrypt} 
                  disabled={isDecrypting}
                >
                  {isDecrypting ? (
                    "🔓 Verifying..."
                  ) : rebalance.isVerified ? (
                    "✅ Verified"
                  ) : decryptedWeight !== null ? (
                    "🔄 Re-verify"
                  ) : (
                    "🔓 Verify Decryption"
                  )}
                </button>
              )}
            </div>
            <div className="fhe-info">
              <div className="fhe-icon">🔐</div>
              <div>
                <strong>FHE Encrypted Data</strong>
                <p>Weight encrypted on-chain. Click to perform offline decryption and on-chain verification.</p>
                {!isConnected && (
                  <p className="fhe-warning">⚠️ Wallet connection required</p>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className="modal-footer">
          <button onClick={onClose} className="close-btn">Close</button>
          {!rebalance.isVerified && isConnected && isFhevmInitialized && (
            <button 
              onClick={handleDecrypt} 
              disabled={isDecrypting}
              className="verify-btn"
            >
              {isDecrypting ? "Verifying..." : "Verify on-chain"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default App;