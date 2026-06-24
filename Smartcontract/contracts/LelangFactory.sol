// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "./LelangSealedBid.sol";

contract LelangFactory {
    address[] public deployedAuctions;

    event AuctionCreated(address indexed contractAddress, address indexed seller, string assetId);

    function createAuction(
        uint256 _minBid,
        uint256 _biddingTime,
        uint256 _revealTime,
        string memory _assetId
    ) external returns (address) {
        LelangSealedBid newAuction = new LelangSealedBid(
            _biddingTime,
            _revealTime,
            _minBid,
            msg.sender
        );
        
        address auctionAddress = address(newAuction);
        deployedAuctions.push(auctionAddress);
        
        emit AuctionCreated(auctionAddress, msg.sender, _assetId);
        return auctionAddress;
    }

    function getDeployedAuctions() external view returns (address[] memory) {
        return deployedAuctions;
    }
}
