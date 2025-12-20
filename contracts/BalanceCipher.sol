pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract BalanceCipher is ZamaEthereumConfig {
    
    struct AssetData {
        string assetId;                    
        euint32 encryptedWeight;            
        uint256 publicValue;               
        string description;                
        address creator;                   
        uint256 timestamp;                 
        uint32 decryptedWeight;            
        bool isVerified;                   
    }
    
    mapping(string => AssetData) public assetData;
    string[] public assetIds;
    
    event AssetDataCreated(string indexed assetId, address indexed creator);
    event DecryptionVerified(string indexed assetId, uint32 decryptedWeight);
    
    constructor() ZamaEthereumConfig() {
    }
    
    function createAssetData(
        string calldata assetId,
        string calldata name,
        externalEuint32 encryptedWeight,
        bytes calldata inputProof,
        uint256 publicValue,
        string calldata description
    ) external {
        require(bytes(assetData[assetId].assetId).length == 0, "Asset data already exists");
        
        require(FHE.isInitialized(FHE.fromExternal(encryptedWeight, inputProof)), "Invalid encrypted input");
        
        assetData[assetId] = AssetData({
            assetId: name,
            encryptedWeight: FHE.fromExternal(encryptedWeight, inputProof),
            publicValue: publicValue,
            description: description,
            creator: msg.sender,
            timestamp: block.timestamp,
            decryptedWeight: 0,
            isVerified: false
        });
        
        FHE.allowThis(assetData[assetId].encryptedWeight);
        FHE.makePubliclyDecryptable(assetData[assetId].encryptedWeight);
        
        assetIds.push(assetId);
        emit AssetDataCreated(assetId, msg.sender);
    }
    
    function verifyDecryption(
        string calldata assetId, 
        bytes memory abiEncodedClearValue,
        bytes memory decryptionProof
    ) external {
        require(bytes(assetData[assetId].assetId).length > 0, "Asset data does not exist");
        require(!assetData[assetId].isVerified, "Data already verified");
        
        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(assetData[assetId].encryptedWeight);
        
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);
        
        uint32 decodedValue = abi.decode(abiEncodedClearValue, (uint32));
        
        assetData[assetId].decryptedWeight = decodedValue;
        assetData[assetId].isVerified = true;
        
        emit DecryptionVerified(assetId, decodedValue);
    }
    
    function getEncryptedWeight(string calldata assetId) external view returns (euint32) {
        require(bytes(assetData[assetId].assetId).length > 0, "Asset data does not exist");
        return assetData[assetId].encryptedWeight;
    }
    
    function getAssetData(string calldata assetId) external view returns (
        string memory name,
        uint256 publicValue,
        string memory description,
        address creator,
        uint256 timestamp,
        bool isVerified,
        uint32 decryptedWeight
    ) {
        require(bytes(assetData[assetId].assetId).length > 0, "Asset data does not exist");
        AssetData storage data = assetData[assetId];
        
        return (
            data.assetId,
            data.publicValue,
            data.description,
            data.creator,
            data.timestamp,
            data.isVerified,
            data.decryptedWeight
        );
    }
    
    function getAllAssetIds() external view returns (string[] memory) {
        return assetIds;
    }
    
    function rebalanceAssets(
        string[] calldata assetIdsToRebalance,
        externalEuint32[] calldata newEncryptedWeights,
        bytes[] calldata inputProofs
    ) external {
        require(assetIdsToRebalance.length == newEncryptedWeights.length, "Invalid input lengths");
        require(assetIdsToRebalance.length == inputProofs.length, "Invalid input lengths");
        
        for (uint256 i = 0; i < assetIdsToRebalance.length; i++) {
            string calldata assetId = assetIdsToRebalance[i];
            require(bytes(assetData[assetId].assetId).length > 0, "Asset data does not exist");
            
            euint32 newEncryptedWeight = FHE.fromExternal(newEncryptedWeights[i], inputProofs[i]);
            require(FHE.isInitialized(newEncryptedWeight), "Invalid encrypted input");
            
            FHE.allowThis(newEncryptedWeight);
            FHE.makePubliclyDecryptable(newEncryptedWeight);
            
            assetData[assetId].encryptedWeight = newEncryptedWeight;
            assetData[assetId].isVerified = false;
        }
    }
    
    function isAvailable() public pure returns (bool) {
        return true;
    }
}